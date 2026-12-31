import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {KINDS, surfaceFor} from '../src/screen-types.mjs';
import {readManifest, resolveRender} from '../src/uiloom-model.mjs';
import {graphWarnings} from '../src/validate.mjs';

for (const demo of ['unified', 'mobile', 'desktop', 'website']) {
  test(`Fieldnotes ${demo} exposes all eight kinds and both reset outcomes in every device flow`, async () => {
    const root = fileURLToPath(new URL(`../examples/fieldnotes/${demo}/`, import.meta.url));
    const manifest = await readManifest(root);
    assert.deepEqual(graphWarnings(manifest), []);
    if (demo === 'unified') {
      for (const screen of manifest.screens.filter(s=>s.id.endsWith('-home'))) {
        const kind = id => screen.variants.find(v=>v.id===id).kind;
        for (const id of ['default','plan-pro','plan-team']) assert.equal(kind(id),'default');
        assert.equal(kind('notification'),'custom');
      }
    }
    for (const board of manifest.boards ?? [manifest]) {
      const nodes = new Map(board.nodes.map(node => [node.id, node]));
      const edges = new Map(board.edges.map(edge => [edge.id, edge]));
      assert.deepEqual(new Set(board.flows.map(flow => nodes.get(flow.start).device)), new Set(board.nodes.map(node => node.device)));
      for (const flow of board.flows) {
        const routes = flow.edges.map(id => edges.get(id));
        const start = nodes.get(flow.start);
        const follow = (node, action) => {
          const choices = routes.filter(edge => edge.from === node.id && edge.action === action);
          assert.equal(choices.length, 1, `${flow.id}: ${node.id} / ${action}`);
          return nodes.get(choices[0].to);
        };
        // Focused journeys intentionally contain only their own authored actions.
        // Keep the full plan journeys' original coverage assertions below.
        if (demo === 'unified' && flow.id.endsWith('-refresh')) {
          const loading = follow(start, 'refresh');
          assert.equal(loading.variant, 'loading');
          for (const kind of ['success','empty','error','partial','blocked']) {
            const target = follow(loading, 'activity-' + kind);
            assert.equal(target.variant, kind);
            assert.equal(target.device, start.device);
            if (kind !== 'blocked') assert.equal(follow(target, 'refresh'), loading);
          }
          continue;
        }
        if (demo === 'unified' && flow.id.endsWith('-notifications')) {
          const notification = follow(start, 'notification-received');
          assert.equal(notification.variant, 'notification');
          assert.equal(follow(notification, 'notification-cleared'), start);
          continue;
        }
        if (demo === 'unified' && flow.id.endsWith('-reset')) {
          const settings = follow(start, 'settings');
          const account = follow(settings, 'account');
          const dialog = follow(account, 'open-reset');
          assert.equal(dialog.variant, 'confirm-reset');
          assert.equal(follow(dialog, 'cancel-reset'), account);
          assert.equal(follow(dialog, 'confirm-reset'), account);
          assert.equal(follow(account, 'back'), settings);
          assert.equal(follow(settings, 'home'), start);
          continue;
        }
        const account = follow(start, 'account');
        const dialog = follow(account, 'open-reset');
        assert.equal(dialog.screen, account.screen);
        assert.equal(dialog.variant, 'confirm-reset');
        assert.equal(resolveRender(manifest, dialog.screen, dialog.variant, start.device).context.fixture.confirmReset, true);
        assert.equal(follow(dialog, 'cancel-reset'), account);
        assert.equal(follow(dialog, 'confirm-reset'), account);
        const screen = manifest.screens.find(item => item.id === account.screen);
        if (surfaceFor(manifest, screen) === 'web' || start.device === 'desktop') {
          assert.equal(follow(account, 'settings'), follow(start, 'settings'));
        }
        const kinds = routes.map(({to}) => {
          const node = nodes.get(to);
          assert.equal(node.device, start.device);
          const screen = manifest.screens.find(item => item.id === node.screen);
          return screen.variants.find(variant => variant.id === node.variant).kind;
        });
        assert.deepEqual(new Set(kinds), new Set(KINDS));
      }
    }
  });
}
