"""Desktop feedback and proposal regressions. Run with python test/workspace_review.py."""
import json
import os
import re
import subprocess
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from browser_smoke import ROOT, button, read, sample, save, viewer


def project(folder):
    file = sample(folder)
    data = read(file)
    cart = data['screens'][0]
    cart.update(renderer='html', source='cart.html')
    (folder / 'cart.html').write_text('<main><h1>Cart</h1><button id="pay">Continue</button></main>', encoding='utf8')
    data['proposals'] = []
    for state, status, decision in [('expired', 'unhandled', 'pending'), ('loading', 'unhandled', 'approved'),
                                    ('receipt', 'implemented', 'approved')]:
        cart['variants'].append(dict(id=state, name=state.title(), status=status, kind='custom'))
        data['proposals'].append(dict(screen='cart', state=state, decision=decision, proposal='Show '+state+' details.'))
    board = dict(id='main', name='Checkout', **{key:data.pop(key) for key in ('nodes','edges','flows')})
    context = dict(screen='cart', state='default', device='phone', width=393, height=852,
                   source='old.html', theme='default')
    note = dict(id='review', text='Show item count', node='cart', x=.3, y=.14, status='open', scope='preview')
    board['annotations'] = [note, dict(note, id='old', text='Stale button', y=.42, context=context)]
    other = dict(id='other', name='Alternate', nodes=board['nodes'][:1], edges=[], flows=[],
                 annotations=[dict(note, text='Alternate action')])
    data.update(boards=[board, other], nodes=[], edges=[], flows=[])
    file.write_text(json.dumps(data), encoding='utf8')
    return file


def row(page, text):
    return page.locator('.ul-feedback-row').filter(has_text=text).first


def open_item(page, text):
    button(page, 'Feedback').click()
    row(page, text).locator('button').first.click()


def check_undo(browser, folder):
    file = project(folder)
    def notes():
        return read(file)['boards'][0]['annotations']
    with viewer(browser, folder) as page:
        button(page, 'Inspect Continue').click()
        button(page, 'Add note to element').click()
        page.get_by_label('Design note', exact=True).fill('Enlarge the button')
        save(page, button(page, 'Save note'))
        page.get_by_label('Reply', exact=True).fill('Recover after undo')
        save(page, button(page, 'Undo'))
        expect(page.locator('.ul-annotation-popover')).to_have_count(0)
        assert len(notes()) == 2
        button(page, 'Feedback').click()
        expect(page.locator('.ul-feedback')).to_contain_text('Recover after undo')
        expect(button(page, 'Copy draft')).to_be_visible()
        page.keyboard.press('Escape')
        save(page, button(page, 'Redo'))
        open_item(page, 'Enlarge the button')
        expect(page.get_by_label('Reply', exact=True)).to_have_value('Recover after undo')
        page.get_by_label('Reply', exact=True).fill('Increase the weight')
        save(page, button(page, 'Post reply'))
        assert notes()[-1]['thread'][-1]['text'] == 'Increase the weight'
        save(page, button(page, 'Undo'))
        open_item(page, 'Enlarge the button')
        save(page, button(page, 'Mark resolved'))
        assert [event['kind'] for event in notes()[-1]['thread']] == ['resolve']
        save(page, button(page, 'Undo'))
        page.reload()
        open_item(page, 'Enlarge the button')
        expect(button(page, 'Mark resolved')).to_be_enabled()
        assert not notes()[-1].get('thread')


def check_handoffs(browser, folder):
    project(folder)
    with viewer(browser, folder) as page:
        page.context.grant_permissions(['clipboard-read','clipboard-write'])
        action = page.get_by_label('Agent action')
        apply = action.locator('option[value="apply"]')
        button(page, 'Feedback').click()
        row(page, 'Stale button').locator('input').check()
        expect(apply).to_be_disabled()
        button(page, 'Open note').click()
        expect(apply).to_be_disabled()
        page.keyboard.press('Escape')
        button(page, 'Feedback').click()
        row(page, 'item count').locator('input').check()
        action.select_option('apply')
        page.evaluate("navigator.clipboard.writeText('untouched')")
        delayed = []
        page.route('**/__uiloom/feedback', lambda route: delayed.append(route))
        with page.expect_request('**/__uiloom/feedback'):
            button(page, 'Copy instruction').click()
        action.select_option('review')
        row(page, 'Alternate action').locator('input').check()
        delayed[0].continue_()
        page.unroute('**/__uiloom/feedback')
        expect(button(page, 'Copy instruction')).to_be_enabled()
        assert page.evaluate('navigator.clipboard.readText()') == 'untouched'
        button(page, 'Copy instruction').click()
        expect(button(page, 'Copied')).to_be_visible()
        prompt = page.evaluate('navigator.clipboard.readText()')
        assert prompt.startswith('Review only') and prompt.count('feedback show') == 2
        assert ' main review ' in prompt and ' other review ' in prompt
        row(page, 'item count').locator('button').click()
        page.get_by_label('Reply', exact=True).fill('Private text')
        page.keyboard.press('Escape')
        button(page, 'Feedback').click()
        row(page, 'item count').locator('input').check()
        expect(apply).to_be_disabled()
        page.evaluate("Object.defineProperty(navigator,'clipboard',{value:undefined})")
        button(page, 'Copy instruction').click()
        manual = page.get_by_label('Agent instruction')
        expect(manual).to_be_visible()
        assert 'Private text' not in manual.input_value()
        discard = page.locator('button[aria-label^="Discard draft"]')
        expect(discard).to_have_accessible_name(re.compile('.*Private text'))
        discard.click()
        button(page, 'Keep').click()
        expect(row(page, 'Private text')).to_be_visible()
        discard.click()
        button(page, 'Discard').click()
        expect(apply).to_be_enabled()


def check_targets(browser, folder):
    file = project(folder)
    with viewer(browser, folder) as page:
        page.context.grant_permissions(['clipboard-read','clipboard-write'])
        button(page, 'Inspect Continue').click()
        button(page, 'Add note to element').click()
        page.get_by_label('Design note', exact=True).fill('Check the button')
        save(page, button(page, 'Save note'))
        action = page.get_by_label('Agent action')
        apply = action.locator('option[value="apply"]')
        expect(apply).to_be_enabled()
        page.keyboard.press('Escape')
        button(page, 'Feedback').click()
        row(page, 'Check the button').locator('input').check()
        expect(apply).to_be_enabled()
        action.select_option('apply')
        node = page.locator('article[data-node-id="cart"]')
        target = node.frame_locator('.ul-node-viewport iframe').last.locator('#pay')
        # A target can become ambiguous after selection, before the final read.
        target.evaluate("el=>el.insertAdjacentHTML('afterend',el.outerHTML)")
        page.evaluate("navigator.clipboard.writeText('untouched')")
        button(page, 'Copy instruction').click()
        expect(apply).to_be_disabled()
        assert page.evaluate('navigator.clipboard.readText()') == 'untouched'
        target.evaluate_all('els=>els.forEach(el=>el.remove())')
        page.keyboard.press('Escape')
        button(page, 'Feedback').click()
        row(page, 'Check the button').locator('input').check()
        button(page, 'Open note').click()
        button(page, 'Reattach').click()
        node.locator('.ul-note-target').click()
        save(page, button(page, 'Save note'))
        expect(apply).to_be_enabled()
        note = read(file)['boards'][0]['annotations'][-1]
        assert note['previousTargets'][0]['element']['selector'] == '#pay'
        page.keyboard.press('Escape')
        button(page, 'Canvas: Checkout').click()
        page.get_by_role('menuitemradio',name='Alternate').click()
        button(page, 'Feedback').click()
        row(page, 'Check the button').locator('input').check()
        expect(apply).to_be_enabled()
        action.select_option('apply')
        button(page, 'Copy instruction').click()
        expect(button(page, 'Copied')).to_be_visible()
        assert ' main '+note['id']+' ' in page.evaluate('navigator.clipboard.readText()')
        expect(page.locator('.ul-feedback-probe')).to_have_count(0)


def check_conflict(browser, folder):
    file = project(folder)
    def intercept(route):
        if route.request.method == 'PUT':
            data = read(file)
            data['boards'][0]['annotations'][0]['text'] = 'Updated title'
            file.write_text(json.dumps(data), encoding='utf8')
        route.continue_()
    with viewer(browser, folder) as page:
        open_item(page, 'item count')
        page.get_by_label('Reply', exact=True).fill('Keep this reply')
        page.route('**/__uiloom/project', intercept)
        button(page, 'Post reply').click()
        panel = page.locator('.ul-annotation-popover')
        with page.expect_download() as download:
            button(panel, 'Download edits').click()
        assert 'Keep this reply' in download.value.path().read_text(encoding='utf8')
        page.unroute('**/__uiloom/project')
        button(panel, 'Discard edits and reload').click()
        open_item(page, 'Resume draft')
        expect(panel).to_contain_text('Updated title')
        expect(page.get_by_label('Reply', exact=True)).to_have_value('Keep this reply')
        button(page, 'Keep reply on current note').click()
        save(page, button(page, 'Post reply'))
        note = read(file)['boards'][0]['annotations'][0]
        assert note['text'] == 'Updated title' and note['thread'][-1]['text'] == 'Keep this reply'


def check_proposals(browser, folder):
    file = project(folder)
    def record(state):
        return next(p for p in read(file)['proposals'] if p['state'] == state)
    with viewer(browser, folder) as page:
        page.context.grant_permissions(['clipboard-read','clipboard-write'])
        open_item(page, 'Show expired')
        button(page, 'Copy review instruction').click()
        expect(button(page, 'Copied')).to_be_visible()
        prompt = page.evaluate('navigator.clipboard.readText()')
        assert prompt.startswith('Review only') and ' cart expired ' in prompt
        expect(page.get_by_label('Agent action')).to_have_count(0)
        save(page, button(page, 'Approve'))
        before = record('expired')
        button(page, 'Change decision').click()
        button(page, 'Cancel change').click()
        assert record('expired') == before
        button(page, 'Change decision').click()
        save(page, button(page, 'Reject'))
        assert record('expired')['decision'] == 'rejected'
        page.keyboard.press('Escape')
        open_item(page, 'Show receipt')
        count = len(read(file)['boards'][0]['nodes'])
        button(page, 'Show placement options').click()
        page.keyboard.press('Escape')
        expect(button(page, 'Show placement options')).to_be_visible()
        assert len(read(file)['boards'][0]['nodes']) == count
        button(page, 'Show placement options').click()
        save(page, button(page, 'Place on canvas'))
        button(page, 'Back to proposal').click()
        button(page, 'View preview').click()
        button(page, 'Back to proposal').click()
        expect(page.get_by_role('dialog')).to_contain_text('Show receipt')
        assert len(read(file)['boards'][0]['nodes']) == count + 1
        page.locator('.ul-suggestion-comment textarea').fill('Keep the total')
        data = read(file)
        next(p for p in data['proposals'] if p['state'] == 'receipt')['proposal'] = 'Offer a printable receipt.'
        file.write_text(json.dumps(data), encoding='utf8')
        expect(page.get_by_role('dialog')).to_contain_text('The project changed')
        page.keyboard.press('Escape')
        expect(page.locator('.ul-screen-tree [data-state-id="receipt"]')).to_contain_text('Pending')
        open_item(page, 'printable receipt')
        expect(button(page, 'Approve')).to_be_disabled()
        button(page, 'Use draft on this revision').click()
        save(page, button(page, 'Approve'))
        current = record('receipt')
        assert current['note'] == 'Keep the total'
        assert any(p['proposal'] == 'Show receipt details.' for p in current['history'])
        assert len(read(file)['boards'][0]['nodes']) == count + 1


def check_agent(browser, folder):
    file = project(folder)
    def cli(*args, fails=False):
        result = subprocess.run(['node', str(ROOT/'src/cli.mjs'), *args, '--project', '.'],
                                env={**os.environ, 'UILOOM_HOME': str(folder/'registry')},
                                capture_output=True, text=True, cwd=folder)
        assert bool(result.returncode) == fails, result.stderr or result.stdout
        return result.stdout
    with viewer(browser, folder) as page:
        page.context.grant_permissions(['clipboard-read','clipboard-write'])
        open_item(page, 'item count')
        button(page, 'Copy instruction').click()
        expect(button(page, 'Copied')).to_be_visible()
        workspace, board, note, token = page.evaluate('navigator.clipboard.readText()').splitlines()[2].split()[3:7]
        cli('feedback','show','wrong-workspace',board,note,token,fails=True)
        cli('feedback','show',workspace,board,note,token)
        session = json.loads(cli('edit','begin','--workspace',workspace))['id']
        try:
            expect(page.get_by_label('Reply', exact=True)).not_to_be_editable()
            cli('feedback','reply',workspace,board,note,token,'question','Include saved items?', '--session',session)
            cli('feedback','show',workspace,board,note,token,fails=True)
        finally:
            cli('edit','end',session)
        expect(page.locator('.ul-annotation-popover')).to_contain_text('Include saved items?')
        assert read(file)['boards'][0]['annotations'][0]['status'] == 'open'
        page.keyboard.press('Escape')
        def queue():
            return {p['state']:p['revision'] for p in json.loads(cli('review','--proposals'))}
        revisions = queue()
        cli('review','--ack','cart','loading',revisions['loading'],fails=True)
        cli('review','--defer','cart','loading',revisions['loading'])
        assert list(queue()) == ['receipt']
        data = read(file)
        next(p for p in data['proposals'] if p['state'] == 'receipt')['proposal'] = 'Show a receipt with tax.'
        file.write_text(json.dumps(data), encoding='utf8')
        cli('review','--ack','cart','receipt',revisions['receipt'],fails=True)
        changed = next(p for p in json.loads(cli('review','--pending')) if p['state']=='receipt')
        assert changed['status'] == 'implemented'
        cli('review','--decide','cart','receipt',changed['revision'],'approved')
        assert queue()['receipt'] != revisions['receipt']
        cli('review','--ack','cart','receipt',queue()['receipt'])
        assert 'No pending' in cli('review','--proposals')


def check_queue(browser, folder):
    file = project(folder)
    data = read(file)
    for index in range(12):
        key = 'export'+str(index)
        data['screens'][0]['variants'].append(dict(id=key, name='Confirm the international address '+str(index),
                                                  kind='custom', status='unhandled'))
        data['proposals'].append(dict(screen='cart', state=key, decision='pending', proposal='Export option '+str(index)))
    file.write_text(json.dumps(data), encoding='utf8')
    with viewer(browser, folder) as page:
        page.set_viewport_size({'width':1280, 'height':720})
        button(page, 'Feedback').click()
        button(page, 'Proposals').click()
        page.locator('.ul-feedback-all input').check()
        expect(page.locator('.ul-blockers')).to_contain_text('13 items')
        for zoom in (100,150,200):
            page.evaluate("zoom=>document.documentElement.style.fontSize=zoom+'%'",zoom)
            expect(page.locator('.ul-feedback-list')).to_be_in_viewport()
            expect(button(page,'Copy instruction')).to_be_in_viewport(ratio=1)
            assert button(page,'Proposals').evaluate('e=>e.scrollWidth<=e.clientWidth')
        page.evaluate("document.documentElement.style.fontSize='100%'")
        search = page.get_by_label('Search feedback')
        search.fill('Export option')
        target = row(page, 'Export option 9').locator('button')
        target.click()
        page.keyboard.press('Escape')
        button(page, 'Feedback').click()
        expect(target).to_be_focused()
        expect(target).to_be_in_viewport()
        expect(search).to_have_value('Export option')
        expect(button(page,'Proposals')).to_have_attribute('aria-pressed','true')
        search.fill('nothing here')
        button(page,'Clear search').click()
        expect(search).to_have_value('')


def check_pins(browser, folder):
    file = project(folder)
    data = read(file)
    notes = data['boards'][0]['annotations']
    notes[0]['y'] = .94
    for i in range(6):
        notes.append(dict(notes[0], id='copy'+str(i), text='Check alignment '+str(i)))
    notes[0]['thread'] = [dict(id='event'+str(i), kind='question', author='agent',
                               at='2026-12-28T14:30:00Z', text='Question number '+str(i)) for i in range(30)]
    file.write_text(json.dumps(data), encoding='utf8')
    with viewer(browser, folder) as page:
        page.set_viewport_size({'width':1280,'height':720})
        button(page, 'Zoom to Selection (Z)').click()
        cluster = button(page, '7 nearby notes')
        cluster.click()
        group = page.get_by_role('menu', name='Nearby notes')
        page.keyboard.press('End')
        expect(group.get_by_role('menuitem').last).to_be_focused()
        assert group.bounding_box()['y'] + group.bounding_box()['height'] <= page.locator('.ul-docks').bounding_box()['y']
        page.keyboard.press('Escape')
        expect(cluster).to_be_focused()
        button(page, 'Feedback').click()
        names = page.locator('.ul-feedback-row input').evaluate_all("els=>els.map(e=>e.ariaLabel)")
        assert len(names) == len(set(names))
        page.get_by_label('Search feedback').fill('number 26')
        page.locator('.ul-feedback-row button').click()
        expect(page.locator('.ul-note-match')).to_be_in_viewport()
        expect(button(page,'Close design note')).to_be_in_viewport()
        page.evaluate("document.documentElement.style.fontSize='200%'")
        status = page.locator('.ul-note-state small').first
        assert status.evaluate('e=>e.clientHeight<parseFloat(getComputedStyle(e).lineHeight)*1.5')
        button(page, 'Jump to latest').click()
        expect(page.locator('[data-event="event29"]')).to_be_in_viewport()
        expect(button(page,'Close design note')).to_be_in_viewport()
        assert read(file) == data


def check_desktop(browser, folder):
    file = sample(folder)
    before = read(file)
    with viewer(browser, folder) as page:
        button(page, 'Feedback').click()
        button(page, 'Add a design note').click()
        expect(page.locator('.ul-note-target').first).to_be_visible()
        button(page, 'Nodes').click()
        button(page, 'Fit to Canvas (F)').click()
        button(page, 'Prototype').click()
        page.set_viewport_size({'width':1024,'height':690})
        button(page, 'Nodes').click()
        page.wait_for_function("""()=>{
            const left=document.querySelector('.ul-left')?.getBoundingClientRect().right;
            const right=document.querySelector('.ul-right')?.getBoundingClientRect().left;
            const nodes=Array.from(document.querySelectorAll('article[data-node-id]'));
            return nodes.length===3&&nodes.every(el=>{
                const r=el.getBoundingClientRect();
                return r.left>=left&&r.right<=right;
            });
        }""")
        for kind in ['inputs','outputs']:
            trigger = button(page, 'Add '+kind)
            trigger.click()
            page.keyboard.press('End')
            expect(page.get_by_role('menuitem',name='Browse registered states')).to_be_focused()
            page.keyboard.press('Escape')
            expect(trigger).to_be_focused()
            expect(page.locator('.ul-props-menu')).to_have_count(0)
        assert read(file) == before


if __name__ == '__main__':
    with sync_playwright() as playwright:
        chromium = playwright.chromium.launch(headless=True, executable_path=os.environ.get('UILOOM_CHROMIUM'))
        try:
            for check in [check_undo, check_handoffs, check_targets, check_conflict, check_proposals, check_agent,
                          check_queue, check_pins, check_desktop]:
                with tempfile.TemporaryDirectory(prefix='uiloom-review-') as directory:
                    check(chromium, Path(directory))
                print(check.__name__, 'passed')
        finally:
            chromium.close()
