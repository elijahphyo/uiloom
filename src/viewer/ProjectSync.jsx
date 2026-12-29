import React, {useRef, useState} from 'react';

const endpoint = '/__uiloom/project';

export async function putProject(project, tag) {
  const condition = tag === null ? {'If-None-Match':'*'} : {'If-Match':tag};
  const response = await fetch(endpoint, {
    method:'PUT',
    headers:{'Content-Type':'application/json', ...condition},
    body:JSON.stringify(project),
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error ?? 'Project save failed'), {status:response.status});
  return {project:data, tag:response.headers.get('ETag')};
}

// All graph, annotation, settings and board edits share one queue and revision.
// Never advance the revision of a local draft to an unrelated external edit.
export function useProjectSync(initialTag, onExternal, busy) {
  const tag = useRef(initialTag);
  const writes = useRef(0);
  const queue = useRef(Promise.resolve());
  const draft = useRef(null);
  const refreshNeeded = useRef(false);
  const [stale, setStale] = useState(false);
  const [conflict, setConflict] = useState(null);
  const [saving, setSaving] = useState(false);
  // The watch loop is long-lived. Resume the current thread after a clean
  // external refresh, even if it was opened after the loop started.
  const external=useRef(onExternal);
  external.current=onExternal;
  const isBusy = useRef();
  isBusy.current = busy;

  function persist(next) {
    writes.current++;
    setSaving(true);
    const result = queue.current.then(async () => {
      try {
        if (draft.current) throw Object.assign(new Error('Project changed on disk'), {status:412});
        const saved = await putProject(next, tag.current);
        tag.current = saved.tag;
        return saved.project;
      } catch (error) {
        if (error.status === 412) {
          draft.current = next;
          setConflict(next);
        }
        throw error;
      } finally {
        if (--writes.current === 0) setSaving(false);
      }
    });
    queue.current = result.catch(() => {});
    return result;
  }

  async function refresh(changed) {
    if (changed) refreshNeeded.current = true;
    if (!refreshNeeded.current || writes.current || draft.current || (!changed && isBusy.current())) return;
    const base = tag.current;
    const response = await fetch(endpoint, {cache:'no-store'});
    if (!response.ok) return;
    const incoming = response.headers.get('ETag');
    // A new revision can arrive mid-comment. Notify the open editor without
    // replacing its input or advancing the tag used by conditional writes.
    if (base !== tag.current || writes.current || draft.current) return;
    setStale(incoming !== base);
    if (isBusy.current()) return;
    const project = incoming !== base ? await response.json() : null;
    if (base !== tag.current || writes.current || draft.current || isBusy.current()) return;
    refreshNeeded.current = false;
    if (project) external.current(project,incoming);
  }
  return {persist, refresh, saving, conflict, stale, tag};
}

export function ProjectConflict({draft,inline=false}) {
  const panel=useRef(null);
  React.useLayoutEffect(()=>{
    if(inline)panel.current?.scrollIntoView({block:'nearest'});
  },[inline]);
  function download() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(draft,null,2)+'\n'],{type:'application/json'}));
    link.download = 'uiloom-unsaved.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  return <div ref={panel} className={inline?"ul-review-conflict":"ul-watch-error ul-project-conflict"} role="alert">
    <b>Project changed on disk</b>
    <span>Saving paused. Download your unsaved edits before discarding them.</span>
    <button type="button" onClick={download}>Download edits</button>
    <button type="button" onClick={()=>location.reload()}>Discard edits and reload</button>
  </div>;
}
