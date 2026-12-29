"""Optional rendering audit. Uses the Playwright installation from browser_smoke.py.

The contrast calculation samples computed foreground and composited solid backgrounds.
It cannot certify gradients, images, canvas drawing or assistive technology behavior.
"""
import os
import shutil
import tempfile
import urllib.parse
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from browser_smoke import ROOT, viewer, button, read, canvas_settings


# Check the drawn interface. The editor's freeform world can extend offscreen by
# design. Its actual rendered documents are checked independently at native size.
CHECKS = r"""()=>{
 const errors=[], label=e=>e.getAttribute('data-ui')||e.className||e.localName;
 const color=s=>s.startsWith('rgb')?s.match(/[\d.]+/g).map(Number):null;
 const blend=(a,b)=>a.slice(0,3).map((v,i)=>v*(a[3]??1)+b[i]*(1-(a[3]??1)));
 const lum=rgb=>rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4)).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
 function bg(el){
   if(!el)return [255,255,255];
   const c=color(getComputedStyle(el).backgroundColor);
   return c&&c[3]!==0?(c[3]===undefined?c:blend(c,bg(el.parentElement))):bg(el.parentElement)
 }
 for(const el of document.querySelectorAll('body *')){
   if(!(el instanceof HTMLElement)||el.closest('[inert],[aria-hidden=true],.ul-world,script,style,svg,details:not([open]) > :not(summary)')||!el.getClientRects().length)continue;
   const s=getComputedStyle(el),rect=el.getBoundingClientRect(),size=parseFloat(s.fontSize);
   if(!rect.width||!rect.height||s.visibility==='hidden')continue;
   if(!el.matches('.ul-workspace')&&el.clientWidth>0&&el.scrollWidth>el.clientWidth+2&&!['auto','scroll'].includes(s.overflowX)&&!el.matches('input,textarea')&&s.textOverflow!=='ellipsis')errors.push('overflow '+label(el)+' '+(el.scrollWidth-el.clientWidth));
   if(el.matches('button,input,textarea,select,[role=button]')&&!el.disabled){
     let hit=el.matches('input[type=checkbox]')&&el.labels?.[0]||el;
     if(Math.min(hit.offsetWidth,hit.offsetHeight)<24)errors.push('size '+label(el)+' '+hit.offsetWidth+'x'+hit.offsetHeight);
     if(!el.textContent.trim()&&!el.labels?.length&&!el.getAttribute('aria-label')&&!el.getAttribute('aria-labelledby')&&!el.title)errors.push('name '+label(el));
   }
   if([...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&s.opacity!=='0'&&!el.matches('button:disabled,button:disabled *')){
     if(size>0&&size<11.99)errors.push('text '+label(el)+' '+size);
     // Hardware status text overlays the iframe, not its parent shell.
     if(el.matches('.ul-device-status .ul-device-time'))continue;
     const c=color(s.color);if(!c)continue;
     const b=bg(el),a=blend(c,b),contrast=(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
     if(contrast<(size>=24||size>=18.67&&Number(s.fontWeight)>=700?3:4.5))errors.push('contrast '+label(el)+' '+c.slice(0,3).join('.')+' on '+b.map(Math.round).join('.')+' '+contrast.toFixed(2))
   }
 }
 return [...new Set(errors)]
}"""


def check_workspace(browser,folder):
    project=folder/'fieldnotes/unified'
    with viewer(browser,project) as page:
        button(page,'Prototype').wait_for()
        issues={}
        def report(name):
            page.wait_for_timeout(350)
            for problem in page.evaluate(CHECKS):issues.setdefault(problem,[]).append(name)
            status = page.locator('.ul-prototype-device .ul-device-time')
            if status.count() and status.is_visible():
                # Compare the actual source background at the time label position.
                # The preview is sandboxed; Playwright evaluates in its own frame.
                iframe = page.locator('.ul-prototype-device iframe').first
                r,t = iframe.bounding_box(),status.bounding_box()
                if r and t:
                    foreground = status.evaluate("el=>getComputedStyle(el).color")
                    contrast = iframe.content_frame.locator('html').evaluate(r'''(el,{x,y,foreground})=>{
                      const rgb=s=>s.startsWith('rgb')?s.match(/[\d.]+/g).map(Number):null;
                      const layers=[];let node=document.elementFromPoint(innerWidth*x,innerHeight*y);
                      while(node){const c=rgb(getComputedStyle(node).backgroundColor);if(c)layers.push(c);node=node.parentElement;}
                      const dark=matchMedia('(prefers-color-scheme: dark)').matches;
                      let bg=dark?[18,18,18]:[255,255,255];
                      for(const c of layers.reverse()){const a=c[3]??1;bg=bg.map((b,i)=>c[i]*a+b*(1-a));}
                      const lum=c=>c.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
                      const a=lum(rgb(foreground)),b=lum(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
                    }''',dict(x=(t['x']+t['width']/2-r['x'])/r['width'],y=(t['y']+t['height']/2-r['y'])/r['height'],foreground=foreground))
                    if contrast<4.5:issues.setdefault(f'status overlay contrast {contrast:.2f}',[]).append(name)

        for w,h in [(1024,768),(1280,800),(1580,1020),(1920,1080)]:
            page.set_viewport_size({'width':w,'height':h})
            for mode in ['Canvas','Nodes','Moodboard','Prototype']:
                button(page,mode).first.click()
                report(f"{mode} {w}")
                if mode=='Canvas' and w>=1200:
                    bar=page.locator('.ul-top-right').bounding_box()
                    assert bar and bar['height']<=48,(w,bar)
            button(page,'Canvas').first.click()
        button(page,'Workspace settings').click()
        report('Project settings')
        for name in ['Preferences','Shortcuts','About & updates']:
            page.get_by_role('tab',name=name).click()
            report(name)
            if name=='Preferences':
                for forced in ['active','none']:
                    page.emulate_media(forced_colors=forced)
                    for box in page.locator('.ul-settings-preference input').all():
                        expect(box).to_be_checked()
                        box.focus()
                        before=box.screenshot()
                        box.press('Space')
                        expect(box).not_to_be_checked()
                        assert box.screenshot()!=before,'Preference changed without a visible checkmark'
                        box.press('Space')
                        expect(box).to_be_checked()
        page.keyboard.press('Escape')
        canvas_settings(page)
        report('Canvas settings')
        page.keyboard.press('Escape')
        for name in ['Components','Assets','Screens']:
            page.locator('.ul-project-panel').get_by_text(name,exact=True).first.click()
            report(name)
        button(page,'Feedback').click()
        report('Feedback')
        expect(page.get_by_label('Search feedback')).to_be_focused()
        page.keyboard.press('Escape')
        expect(button(page,'Feedback')).to_be_focused()
        page.keyboard.press('Enter')
        page.locator('.ul-feedback-row button').first.click()
        for w,h in [(1920,1080),(1440,900),(1280,800),(1024,768)]:
            page.set_viewport_size({'width':w,'height':h})
            report(f'Thread {w}')
            target=page.locator('.ul-annotation-highlight').first.bounding_box()
            thread=page.locator('.ul-annotation-popover').bounding_box()
            assert target and thread
            assert any(a[axis]+a[size]<=b[axis] for a,b in [(thread,target),(target,thread)]
                       for axis,size in [('x','width'),('y','height')]),(w,target,thread)
        page.set_viewport_size({'width':1920,'height':1080})
        page.keyboard.press('Escape')
        expect(button(page,'Feedback')).to_be_focused()
        button(page,'Feedback').click()
        button(page,'Proposals').click()
        page.locator('.ul-feedback-row button').first.click()
        report('Proposal review')
        page.keyboard.press('Escape')
        page.set_viewport_size({'width':1280,'height':720})
        for scale in (100,150,200):
            page.evaluate("size=>document.documentElement.style.fontSize=size+'%'",scale)
            tabs=page.locator('.ul-explorer-sections')
            assert tabs.evaluate('el=>el.scrollWidth<=el.clientWidth+1'),scale
            button(page,'Feedback').click()
            page.locator('.ul-feedback-all input').check()
            page.wait_for_timeout(180)
            panel=page.locator('.ul-feedback').bounding_box()
            copy=button(page,'Copy instruction').bounding_box()
            assert copy['y']+copy['height']<=panel['y']+panel['height'],(scale,panel,copy)
            assert page.locator('.ul-feedback-list').bounding_box()['height']>=120
            page.keyboard.press('Escape')
        assert not issues,issues
        print('Desktop modes, settings, feedback and keyboard return passed')


def check_examples(browser,folder):
    count=0
    for demo in ['themes','desktop','mobile','website','unified']:
        project=folder/'fieldnotes'/demo
        m=read(project/'uiloom.json')
        results={}
        with viewer(browser,project) as p:
            origin=p.url.split('index.html')[0]
            for s in m['screens']:
                for state in s.get('states',s.get('variants')):
                    if state['status']!='implemented':continue
                    for device in m['devices']:
                        if device['id'] not in s['devices']:continue
                        p.set_viewport_size({'width':device['width'],'height':device['height']})
                        for theme in s['themes']:
                            key='/'.join([demo,s['id'],state['id'],device['id'],theme])
                            params=dict(screen=s['id'],variant=state['id'],device=device['id'],theme=theme)
                            resp=p.goto(origin+'__uiloom/render?'+urllib.parse.urlencode(params))
                            assert resp.ok,(key,resp.status)
                            p.locator('#root > *').first.wait_for(state='attached')
                            p.wait_for_function("()=>getComputedStyle(document.documentElement).getPropertyValue('--space-1').trim()==='4px'")
                            issues=p.evaluate(CHECKS)
                            for issue in issues:results.setdefault(issue,[]).append(key)
                            count+=1
        assert not results,(demo,results)
    print(f'{count} screen, device and theme combinations passed')


def check_enlarged_text(browser,folder):
    with viewer(browser,folder/'fieldnotes/unified') as p:
        origin=p.url.split('index.html')[0]
        issues={}
        for w,h in [(320,640),(393,852),(600,800),(820,1180),(1024,768),(1440,900)]:
            p.set_viewport_size({'width':w,'height':h})
            for screen in ['app-home','app-settings','app-account','site-home','site-settings','site-account']:
                d='phone' if w<600 else 'tablet-p'
                p.goto(f'{origin}__uiloom/render?screen={screen}&variant=default&device={d}&theme=dark')
                p.locator('#root > *').first.wait_for(state='attached')
                p.evaluate("document.documentElement.style.fontSize='200%'")
                for problem in p.evaluate(CHECKS):
                    issues.setdefault(problem,[]).append((screen,w))
        assert not issues,issues
        print('Enlarged text reflow passed')


if __name__ == '__main__':
    with sync_playwright() as pw, tempfile.TemporaryDirectory(prefix='uiloom-design-') as tmp:
        folder=Path(tmp)
        shutil.copytree(ROOT/'examples/fieldnotes',folder/'fieldnotes')
        chromium=pw.chromium.launch(headless=True,executable_path=os.environ.get('UILOOM_CHROMIUM'))
        check_workspace(chromium,folder)
        check_examples(chromium,folder)
        check_enlarged_text(chromium,folder)
        chromium.close()
