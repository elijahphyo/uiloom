// Render-time compatibility for the four hardware CSS insets. Never modify source.
export function adaptSafeAreaCSS(css){
 return css.replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\benv\(\s*safe-area-inset-(top|bottom|left|right)\s*(?=[,)])/gi,(token,side,offset)=>{
  if(!side)return token;
  return 'var(--uiloom-safe-area-'+side.toLowerCase()+(css[offset+token.length]===')'?',0px':'');
 });
}
export function adaptSafeAreaHTML(html){
 return html.replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>|<style\b[^>]*>[\s\S]*?<\/style\s*>|<[a-z][^>]*>/gi,tag=>{
  if(/^<style\b/i.test(tag))return tag.replace(/^(<style\b[^>]*>)([\s\S]*)(<\/style\s*>)$/i,(_,a,b,c)=>a+adaptSafeAreaCSS(b)+c);
  if(/^<script\b|^<!--/i.test(tag))return tag;
  return tag.replace(/(\sstyle\s*=\s*)(["'])([\s\S]*?)\2/gi,(_,a,q,css)=>a+q+adaptSafeAreaCSS(css)+q);
 });
}
