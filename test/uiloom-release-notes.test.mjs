import test from 'node:test';
import assert from 'node:assert/strict';
import { publishedNotes,previousForUpdate } from '../src/viewer/release-notes.mjs';

const markdown=`# Changelog
## [Unreleased]
### Added
- Not published yet.
## [0.2.0]
- New stable release.
## [0.1.0-dev.2]
### Added
- New preview.
## [0.1.0-dev.1]
- Fix.
## [0.1.0-dev.0]
- Initial preview.
`;

test('release notes include skipped actual versions and exclude Unreleased and future versions',()=>{
 assert.deepEqual(publishedNotes(markdown,'0.1.0-dev.2','0.1.0-dev.0').map(entry=>entry.version),['0.1.0-dev.2','0.1.0-dev.1']);
 assert.deepEqual(publishedNotes(markdown,'0.1.0-dev.1').map(entry=>entry.version),['0.1.0-dev.1','0.1.0-dev.0']);
});

test('first launch and same-version restart are not updates; valid previous marker is allowed',()=>{
 assert.equal(previousForUpdate('0.1.0-dev.2',null,null),null);
 assert.equal(previousForUpdate('0.1.0-dev.2','0.1.0-dev.2','0.1.0-dev.1'),null);
 assert.equal(previousForUpdate('0.1.0-dev.2',null,'0.1.0-dev.1'),'0.1.0-dev.1');
 assert.equal(previousForUpdate('0.1.0-dev.2','0.1.0-dev.0',null),'0.1.0-dev.0');
 assert.equal(previousForUpdate('0.1.0-dev.1','0.1.0-dev.2',null),null);
 assert.equal(previousForUpdate('0.1.0-dev.2','not a version',null),null);
});

test('release-note content remains literal text and cannot introduce markup',()=>{
 const [entry]=publishedNotes('## [0.1.0]\n### Fixed\n- <script>alert(1)</script>','0.1.0');
 assert.deepEqual(entry.lines,['### Fixed','- <script>alert(1)</script>']);
});
