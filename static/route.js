// A Pages project has a subdirectory and no server-side route fallback.
// Keep the page name in the query so links and reloads request the same HTML.
export const pages = document.documentElement.hasAttribute('data-pages')
const base = location.protocol==='file:' ? location.href.split(/[?#]/)[0] : new URL('.',location.href).pathname
export function currentPath(){
  return pages ? '/'+(new URLSearchParams(location.search).get('page')||'') : location.pathname
}
export function href(route) {
  if(!pages)return route
  // Use a neutral URL for parsing, even if the file lives on a Windows drive.
  const {pathname,search,hash}=new URL(route,'https://localhost/')
  const query=new URLSearchParams()
  if(pathname!=='/')query.set('page',pathname.slice(1))
  for(const [name,value] of new URLSearchParams(search))query.append(name,value)
  const suffix=query.toString().replaceAll('%2F','/')
  return base+(suffix?'?'+suffix:'')+hash
}

export const picnic=document.getElementById('offline-picnic')?.textContent||(pages?'./picnic.webp':'/picnic.webp')
