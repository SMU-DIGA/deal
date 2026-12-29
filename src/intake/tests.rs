use super::*;

#[tokio::test]
async fn both_stories_shape_the_model_and_only_your_story_shapes_your_hints() {
    let notes = [
        "周三我要接孩子，绝对不能开会，只能周五。".into(),
        "我希望周三开会，周五也可以。".into(),
    ];
    let model = propose(&notes, true, false, None).await;
    assert_eq!(model.options, ["周三", "周五"]);
    assert!(!serde_json::to_string(&model).unwrap().contains("接孩子"));
    assert!(model.one_time);
    for (note, values) in notes.iter().zip([[-1, 50], [90, 50]]) {
        let hints = interpret(note, &model.options, true, false).await;
        assert_eq!(hints.values, values.map(Some));
        assert_eq!(hints.floor, None);
        assert_eq!(hints.mode, "local");
    }
    let weekly = local_model(
        &[
            "Every week I prefer Wednesday.".into(),
            "星期五也行。".into(),
        ],
        false,
    );
    assert_eq!(weekly.options, ["Wednesday", "Friday"]);
    assert!(!weekly.one_time);
    assert_eq!(
        local_hints("星期五也行。", &weekly.options, false).values,
        [None, Some(50)]
    );
}

#[test]
fn time_qualifiers_survive_drafting() {
    let notes = ["每周一次，周三早上不行。".into(), "礼拜五晚上可以。".into()];
    let model = local_model(&notes, true);
    assert_eq!(model.options, ["周三上午", "周五晚上"]);
    assert!(!model.one_time);
    assert_eq!(
        local_hints(&notes[0], &model.options, true).values,
        [Some(-1), None]
    );
    let notes = [
        "I prefer Wednesday morning.".into(),
        "Friday afternoon works.".into(),
    ];
    let model = local_model(&notes, false);
    assert_eq!(model.options, ["Wednesday morning", "Friday afternoon"]);
    assert_eq!(
        local_hints(&notes[1], &model.options, false).values,
        [None, Some(50)]
    );
}

#[test]
fn lack_of_evidence_does_not_mean_acceptance() {
    let names = ["周三".into(), "周五".into()];
    for (note, expected) in [
        ("周三有点事，绝对不能参加。", [Some(-1), None]),
        ("周三不确定，周五我不是不能去", [None, None]),
        ("周三可以。周三没空。周五不太方便", [None, Some(10)]),
        ("只能周五", [Some(-1), Some(50)]),
        ("我不确定是不是只能周五。", [None, None]),
        ("周三可以吗？只能周五吗？", [None, None]),
        ("I can only do Friday", [Some(-1), Some(50)]),
        ("Fridays only.", [Some(-1), Some(50)]),
        ("I commonly attend on Friday.", [None, None]),
        ("I only prefer Wednesday.", [Some(90), None]),
        (
            "I don’t like Wednesday but Friday is fine",
            [Some(10), Some(50)],
        ),
        ("Maybe Wednesday. Friday is impossible.", [None, Some(-1)]),
        ("Wednesday works. I cannot meet on Wednesday.", [None, None]),
        ("I don't know yet.", [None, None]),
    ] {
        assert_eq!(local_hints(note, &names, false).values, expected, "{note}");
    }
    assert_eq!(local_hints("平均至少60分。", &names, true).floor, Some(60));
    assert_eq!(
        local_hints("I need at least 7 hours.", &names, false).floor,
        None
    );
}

#[test]
fn sparse_input_leads_to_follow_up_or_bounded_drafts() {
    for (a, b, zh, count) in [
        ("我不知道", "还说不清", true, 0),
        ("I'd like the afternoon", "I am unsure", false, 1),
        ("早上行吗？", "我喜欢晚上", true, 2),
        ("I like the park", "I prefer the museum", false, 2),
        ("家务太多", "不想洗碗", true, 3),
        ("I need quiet", "I work late", false, 3),
        ("选项：打车、公交", "选项：公交、步行", true, 3),
    ] {
        let model = local_model(&[a.into(), b.into()], zh);
        assert_eq!(model.options.len(), count, "{model:?}");
        assert!(model.options.iter().all(|s| valid(s, 48)));
        assert!(valid(&model.question, 180));
    }
    let model = local_model(
        &[
            "Options: Train, Drive, train. Can we rotate weekly?".into(),
            "No rotation.".into(),
        ],
        false,
    );
    assert!(model.one_time);
    assert_eq!(model.options, ["Train", "Drive"]);
}

#[test]
fn untrusted_drafts_cannot_inject_scores_or_proof() {
    let mut model = json!({"options":["Coffee","Tea"],"one_time":true,"question":"Any other ideas?","proof":"fabricated"});
    assert!(
        serde_json::to_value(read_model(model.clone()).unwrap())
            .unwrap()
            .get("proof")
            .is_none()
    );
    for invalid in [
        json!(["Tea", " tea "]),
        json!([""]),
        json!(["x".repeat(49)]),
        json!(["a", "b", "c", "d", "e", "f", "g"]),
    ] {
        model["options"] = invalid;
        assert!(read_model(model.clone()).is_none());
    }
    let mut hints = json!({"values":[-1,null],"floor":null,"question":"Could you try tea?"});
    assert_eq!(
        read_hints(hints.clone(), 2).unwrap().values,
        [Some(-1), None]
    );
    for (key, bad) in [
        ("floor", json!(101)),
        ("values", json!([70, 90])),
        ("values", json!([-1])),
        ("question", json!("")),
    ] {
        let old = hints[key].take();
        hints[key] = bad;
        assert!(read_hints(hints.clone(), 2).is_none());
        hints[key] = old;
    }
}

#[test]
fn only_the_speakers_own_statement_suggests_a_rating() {
    let options = ["周三".into(), "周五".into()];
    for (note, expected) in [
        ("我想周三，他说周五", [Some(90), None]),
        ("我想周三，他说他只能周五。", [Some(90), None]),
        ("她说周三不行，我周五可以。", [None, Some(50)]),
        ("周三行，周五没空", [Some(50), Some(-1)]),
        ("我只有周三得上班", [None, None]),
        ("Only Friday is busy.", [None, None]),
        ("周三不行，周五可以", [Some(-1), Some(50)]),
        (
            "I prefer Wednesday, she can only do Friday",
            [Some(90), None],
        ),
        ("Friday. Wednesday.", [None, None]),
        ("我想想周三，周五还不确定", [None, None]),
    ] {
        assert_eq!(local_hints(note, &options, true).values, expected, "{note}");
    }
}

#[test]
fn no_hints_for_broader_times_or_unrelated_ideas() {
    let note = "我只有周三晚上有空";
    let options = ["周三", "周三上午", "周三晚上", "周五", "线上"].map(String::from);
    assert_eq!(
        local_hints("我只能周三晚上8-9点", &options, true).values,
        [None; 5]
    );
    let hours = ["周三晚上8点", "周三晚上9点"].map(String::from);
    assert_eq!(
        local_hints("只能周三晚上8点", &hours, true).values,
        [Some(50), Some(-1)]
    );
    assert_eq!(
        local_hints(note, &options, true).values,
        [None, Some(-1), Some(50), Some(-1), None]
    );
    let model = local_model(&[note.into(), "我周五可以".into()], true);
    assert_eq!(model.options, ["周三晚上", "周五"]);
    assert_eq!(
        local_hints("我只喜欢周三晚上", &model.options, true).values,
        [Some(90), None]
    );
    for (note, slot, other, zh) in [
        (
            "我只能周三晚上8点以后",
            "周三晚上8点以后",
            "周三晚上8点",
            true,
        ),
        ("周三 18:30 可以", "周三18:30", "周三", true),
        (
            "周三晚上七点到九点可以",
            "周三晚上七点到九点",
            "周三晚上",
            true,
        ),
        (
            "I can only do Wednesday after 8 pm",
            "Wednesday after 8 pm",
            "Wednesday 8 pm",
            false,
        ),
    ] {
        let draft = local_model(&[note.into(), "Friday".into()], zh);
        assert_eq!(draft.options[0], slot, "{note}");
        let hints = local_hints(note, &[slot.into(), other.into()], zh);
        assert_eq!(hints.values, [Some(50), None], "{note}");
    }
}

#[tokio::test]
async fn dinner_choices_and_retry_are_grounded_in_individual_notes() {
    let notes = ["我想吃火锅".into(), "我更想吃寿司".into()];
    let model = propose(&notes, true, false, None).await;
    assert_eq!(model.options, ["火锅", "寿司"]);
    for (note, ratings) in notes.iter().zip([[Some(90), None], [None, Some(90)]]) {
        assert_eq!(local_hints(note, &model.options, true).values, ratings);
    }
    let previous = json!({"question":model.question,"options":model.options,"one_time":true,"met_requirements":false});
    let revised = propose(&notes, true, false, Some(previous)).await;
    assert_eq!(revised.options.len(), 3);
    assert!(revised.options[2].contains("各自点餐"));
    assert_eq!(
        local_hints(&notes[1], &revised.options, true).values[2],
        None
    );
    assert_eq!(
        local_model(&["I want hot pot".into(), "I prefer sushi.".into()], false).options,
        ["Hot pot", "Sushi"]
    );
}

#[tokio::test]
async fn follow_ups_are_specific_without_imposing_an_unstated_topic() {
    let previous = |model: &Model| {
        Some(
            json!({"options":model.options,"question":model.question,"one_time":model.one_time,"met_requirements":null}),
        )
    };
    let unknown = ["Not sure yet".into(), "I'm not sure either.".into()];
    let vague = propose(&unknown, false, false, None).await;
    let next = propose(&unknown, false, false, previous(&vague)).await;
    assert_ne!(vague.question, next.question);
    assert!(next.options.is_empty());
    let chores = propose(
        &[
            "Not sure yet".into(),
            "I'm not sure either.\nSplit chores".into(),
        ],
        false,
        false,
        previous(&vague),
    )
    .await;
    assert_eq!(chores.options.len(), 3);
    let mut notes = ["约时间".into(), "还说不清".into()];
    let scheduling = propose(&notes, true, false, None).await;
    assert!(scheduling.options.is_empty() && scheduling.question.contains("时段"));
    notes[1].push_str("\n上午");
    let first = propose(&notes, true, false, previous(&scheduling)).await;
    assert_eq!(first.options, ["上午"]);
    notes[1].push_str("\n下午");
    let both = propose(&notes, true, false, previous(&first)).await;
    assert_eq!(both.options, ["上午", "下午"]);
    let short = propose(&["下午".into()], true, false, previous(&first)).await;
    assert_eq!(short.options, both.options);
    let still_unsure = propose(
        &["上午".into(), "说不清".into()],
        true,
        false,
        previous(&first),
    )
    .await;
    assert_ne!(first.question, still_unsure.question);
    assert_eq!(still_unsure.options.len(), 2);
}
