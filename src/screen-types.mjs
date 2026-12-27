// Shared by manifest validation, setup, Explorer, and the workflow graph.
export const SCREEN_TYPES = [
  {id:'app', name:'App', color:'var(--ul-app-screen-color,#8bb7ff)', description:'An application viewport with simulated device safe areas. Use it for standalone phone, tablet or desktop apps.'},
  {id:'web', name:'Web', color:'var(--ul-web-screen-color,#6fd8ae)', description:'A browser page with optional browser chrome and full-document measurement. Includes websites and web apps.'},
];

export const STATE_TYPES = [
  {id:'default', name:'Default', color:'#e5edf9', description:'Expected ready interface, including normal content, alternate configurations and untouched forms.'},
  {id:'loading', name:'Loading', color:'#46d8ed', description:'Waiting for data, refresh, submission or processing.'},
  {id:'empty', name:'Empty', color:'#9fa9b8', description:'No content or matching results after a successful request, including first use.'},
  {id:'error', name:'Error', color:'#ff6f95', description:'A failed operation or screen-level validation problem that needs feedback or correction.'},
  {id:'partial', name:'Partial', color:'#ffd166', description:'Usable content remains while some data or functions are unavailable, including degraded offline use.'},
  {id:'blocked', name:'Blocked', color:'#ff965c', description:'Progress requires access, authentication, consent, eligibility or another prerequisite.'},
  {id:'success', name:'Success', color:'#62e6a3', description:'Explicit feedback that an action completed successfully.'},
  {id:'custom', name:'Custom', color:'#c084fc', description:'A meaningful interaction or domain state outside the other kinds, such as open navigation, editing or selection mode.'},
];

export const KINDS = STATE_TYPES.map(type=>type.id);
export const SURFACES = SCREEN_TYPES.map(type=>type.id);
export const productFor = manifest => manifest?.product ?? (manifest?.platform === 'website' ? 'website' : 'app');
export const surfaceFor = (manifest,screen) => screen?.surface ?? (productFor(manifest) === 'website' ? 'web' : 'app');
