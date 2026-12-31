"""Read-only Chromium benchmark for a trusted UILoom project.

Run with python test/flows_performance.py <workspace-directory> [--near] [--named] [--all-arrows].
The workspace is served directly, without CLI initialization. All HTTP writes
and cross-origin requests are blocked before the viewer opens.
"""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import statistics
import subprocess

from browser_smoke import ROOT, SERVER, button, choose, sync_playwright


def hashes(folder):
    return {f.relative_to(folder): hashlib.sha256(f.read_bytes()).hexdigest()
            for f in folder.rglob('*') if f.is_file()}


def measure(samples):
    return dict(median=round(statistics.median(samples), 1),
                p95=sorted(samples)[math.ceil(len(samples)*.95)-1], worst=max(samples))


def benchmark(browser, folder, near, named=False, all_arrows=False):
    project = json.loads((folder/'uiloom.json').read_bytes())
    board = project.get('boards', [project])[0]
    print(board.get('name'), len(board['nodes']), 'placements,', len(board['edges']), 'connections')
    with subprocess.Popen(['node', '--input-type=module', '-e', SERVER, str(folder)],
                          cwd=ROOT, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True,
                          creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0)) as server:
        origin = server.stdout.readline().strip()
        page = browser.new_page(viewport=dict(width=1536, height=960))
        blocked, errors = [], []

        def guard(route):
            if route.request.url.startswith(origin+'/'):
                if route.request.method == 'GET':
                    return route.continue_()
                blocked.append(route.request.method)
            route.abort()

        page.context.route('**/*', guard)
        page.on('pageerror', lambda error: errors.append(str(error)))
        try:
            if near:
                node = board['nodes'][0]
                device = next(d for d in project['devices'] if d['id'] == node['device'])
                camera = dict(scale=.5, x=768-(node['x']+device['width']/2)*.5,
                              y=480-(node['y']+device['height']/2)*.5)
                prefs = json.dumps(dict(camera=camera, boardId=board.get('id')))
                page.add_init_script("if(window===top)localStorage.setItem('uiloom:workspace-view:v1',"
                                     + json.dumps(prefs) + ")")
            page.goto(origin+'/index.html', wait_until='domcontentloaded')
            button(page, 'Canvas').first.wait_for()
            page.wait_for_timeout(3000)
            if not near:
                button(page, 'Fit to Canvas (F)').click()
                page.wait_for_timeout(450)
            button(page, 'Flows').first.click()
            if named:
                assert board['flows'], 'A named journey is required'
                button(page,'Journeys').click()
                assert page.locator('.ul-explorer-flow-list button[aria-pressed="true"]').inner_text().find(board['flows'][0]['name']) >= 0
                button(page,'Screens').click()
            else:
                choose(page, 'Playback scope', 'Explore board')
            if all_arrows:
                choose(page, 'Visible arrows', 'All arrows')
            print('Scope', board['flows'][0]['id'] if named else 'Explore board',
                  '·', 'All arrows' if all_arrows else 'Auto arrows',
                  '·', page.locator('.ul-world').evaluate('el=>el.style.transform'))
            page.wait_for_timeout(500)
            page.evaluate("""() => {
                window.intervals=[];
                let last;
                function tick(t){
                    if(last) intervals.push(Math.round(t-last));
                    last=t;
                    requestAnimationFrame(tick);
                }
                requestAnimationFrame(tick);
            }""")
            # Two animation frames include the browser's first paint opportunity.
            times = page.evaluate("""async () => {
                const change=async name=>{
                    const btn=[...document.querySelectorAll('.ul-modes button')]
                        .find(b=>b.textContent.trim()===name);
                    const t=performance.now();
                    btn.click();
                    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
                    return Math.round(performance.now()-t);
                };
                const samples=[];
                for(let i=0;i<20;i++){
                    await change('Canvas');
                    samples.push(await change('Flows'));
                    if(!document.querySelector('.ul-flow-paths')) throw Error('Flows did not open');
                }
                return samples;
            }""")
            print('20 warm Canvas to Flows switches (ms)', measure(times))
            print('Mounted frames', page.locator('iframe').count(),
                  'visible paths including overscan', page.locator('[data-edge-id]').count())
            page.mouse.move(717, 478)
            world = page.locator('.ul-world')
            for name, zoom in [('pan', 0), ('zoom in', -1), ('zoom out', 1)]:
                before = world.evaluate('el=>el.style.transform')
                page.evaluate('intervals.length=0')
                if zoom:
                    page.keyboard.down('Control')
                for _ in range(10 if near else 15):
                    if zoom:
                        page.mouse.wheel(0, zoom*(18 if near else 60))
                    else:
                        page.mouse.wheel(5 if near else 14, 8 if near else 35)
                    page.wait_for_timeout(34)
                if zoom:
                    page.keyboard.up('Control')
                page.wait_for_timeout(300)
                assert before != world.evaluate('el=>el.style.transform')
                print(name, 'frame intervals (ms)', measure(page.evaluate('intervals')))
            assert not errors and not blocked, (errors, blocked)
        finally:
            page.close()
            server.stdin.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('workspace', type=Path)
    parser.add_argument('--near', action='store_true', help='Start at 50%% on the first artboard')
    parser.add_argument('--named', action='store_true', help='Use the initial named journey')
    parser.add_argument('--all-arrows', action='store_true', help='Exercise every connection in scope')
    args = parser.parse_args()
    folder = args.workspace.resolve(strict=True)
    initial = hashes(folder)
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True, executable_path=os.environ.get('UILOOM_CHROMIUM'))
            try:
                benchmark(browser, folder, args.near, args.named, args.all_arrows)
            finally:
                browser.close()
    finally:
        assert hashes(folder) == initial, 'Workspace changed during benchmark'
        print(len(initial), 'files unchanged')
