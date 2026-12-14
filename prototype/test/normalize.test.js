import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseInput, normalizeRecord, splitName, linkedinHandleOf, planFor } from '../src/normalize.js';
import { parseCsv, toCsv } from '../src/csv.js';

test('csv: quotes, embedded commas/newlines, BOM', () => {
  const rows = parseCsv('﻿name,title\n"Doe, Jane","VP ""Sales""\nEMEA"\n');
  assert.deepEqual(rows, [['name', 'title'], ['Doe, Jane', 'VP "Sales"\nEMEA']]);
  assert.equal(toCsv([{ a: 'x,y' }], [['a', (r) => r.a]]), 'a\n"x,y"\n');
});

test('splitName drops honorifics and credentials', () => {
  assert.deepEqual(splitName('Dr. Priya K. Patel, PhD'), { firstName: 'Priya', lastName: 'Patel' });
  assert.deepEqual(splitName('Madonna'), { firstName: 'Madonna', lastName: '' });
});

test('linkedin handle extraction', () => {
  assert.equal(linkedinHandleOf('https://www.linkedin.com/in/jane-doe-12ab/?trk=x'), 'jane-doe-12ab');
  assert.equal(linkedinHandleOf('linkedin.com/in/j%C3%B6rg'), 'jörg');
  assert.equal(linkedinHandleOf('https://acme.com'), null);
});

test('CSV with headers maps aliases and routes values by content', () => {
  const { inputs, columns } = parseInput(
    'Full Name,Job Title,Organization,Website,Profile\n'
    + 'Jane Doe,VP Sales,Acme Inc,https://www.acme.com/about,https://linkedin.com/in/janedoe\n');
  assert.equal(columns[1].field, 'title');
  const [j] = inputs;
  assert.equal(j.firstName, 'Jane');
  assert.equal(j.domain, 'acme.com');
  assert.equal(j.linkedinHandle, 'janedoe');
  assert.equal(j.company, 'Acme Inc');
});

test('headerless free-form lines', () => {
  const { inputs } = parseInput([
    'Jane Doe, VP Sales, Acme',
    'https://www.linkedin.com/in/john-smith',
    'Priya Patel - Head of Marketing at globex.io',
    'jane@initech.com',
    'Hooli, CTO',
    'bob@gmail.com, Bob Lee',
  ].join('\n'));
  assert.deepEqual([inputs[0].fullName, inputs[0].title, inputs[0].company], ['Jane Doe', 'VP Sales', 'Acme']);
  assert.equal(inputs[1].linkedinHandle, 'john-smith');
  assert.deepEqual([inputs[2].fullName, inputs[2].title, inputs[2].domain], ['Priya Patel', 'Head of Marketing', 'globex.io']);
  assert.equal(inputs[3].domain, 'initech.com');
  assert.deepEqual([inputs[4].company, inputs[4].title], ['Hooli', 'CTO']);
  assert.equal(inputs[5].domain, '', 'webmail is not a company domain');
});

test('company column holding a domain becomes the domain', () => {
  const i = normalizeRecord({ fullName: 'Jane Doe', company: 'acme.io' });
  assert.equal(i.domain, 'acme.io');
});

test('planFor picks a strategy and estimates credits', () => {
  const p = (rec, o) => planFor(normalizeRecord(rec), o);
  assert.equal(p({ fullName: 'Jane Doe', company: 'Acme' }).strategy, 'email-finder');
  assert.equal(p({ fullName: 'Jane Doe', company: 'Acme' }).credits, 1.5);
  assert.equal(p({ linkedin: 'https://linkedin.com/in/x' }, { verify: false }).credits, 1);
  assert.equal(p({ company: 'Acme', title: 'CTO' }).strategy, 'title-at-company');
  assert.equal(p({ email: 'a@b.com' }).strategy, 'verify-email');
  assert.equal(p({ fullName: 'Jane Doe' }).strategy, 'needs-input');
  assert.equal(p({ fullName: 'Jane', company: 'Acme' }).strategy, 'needs-input');
});
