import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildVideoPayload, dossierIdFromUrl, formatPower, isHybrid, typologieFor } from '../src/bot';
import { isAcceptedDre } from '../src/download';
import { norm } from '../src/ionic';
import { jobSchema } from '../src/schema';

test('typologie selon le projectType', () => {
  assert.equal(typologieFor('Construction'), 'Bâtiment neuf');
  assert.equal(typologieFor('Rénovation'), 'Bâtiment existant');
  assert.equal(typologieFor('renovation hybride'), 'Bâtiment existant');
  assert.equal(typologieFor('Ombrière'), 'Sans bâtiment');
});

test('détection du type hybride', () => {
  assert.equal(isHybrid('Projet Hybride'), true);
  assert.equal(isHybrid('Autoconsommation'), false);
});

test('format de la puissance', () => {
  assert.equal(formatPower(99.5, 'number'), '99.5');
  assert.equal(formatPower(99.5, 'text'), '99,5');
  assert.equal(formatPower(100, null), '100');
});

test('le DRE doit être un PDF, un JPEG ou un PNG', () => {
  assert.equal(isAcceptedDre(Buffer.from('%PDF-1.4')), true);
  assert.equal(isAcceptedDre(Buffer.from([0xff, 0xd8, 0xff, 0xd9])), true);
  assert.equal(isAcceptedDre(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), true);
  assert.equal(isAcceptedDre(Buffer.from('<!DOCTYPE html><html>')), false);
  assert.equal(isAcceptedDre(Buffer.from('pas un fichier')), false);
});

test('identifiant de dossier dans l\'URL du formulaire', () => {
  const base = 'https://www.monespaceconsuel.com/mes-dossiers/dossier/';
  assert.equal(dossierIdFromUrl(`${base}1234567`), '1234567');
  assert.equal(dossierIdFromUrl(`${base}1234567/attestation`), '1234567');
  assert.equal(dossierIdFromUrl(`${base}1234567?suite=1`), '1234567');
  assert.equal(dossierIdFromUrl(`${base}123456`), undefined);
  assert.equal(dossierIdFromUrl(`${base}12345678`), undefined);
  assert.equal(dossierIdFromUrl('https://www.monespaceconsuel.com/connexion'), undefined);
});

test('normalisation des libellés', () => {
  assert.equal(norm('  Saint-Étienne '), 'saint etienne');
});

test('validation du JSON d\'entrée', () => {
  const ok = jobSchema.safeParse({
    plantCode: 'PV001',
    injectedPower: '250.5',
    address: '1 rue X, 34000 Montpellier',
    projectType: 'Construction',
    siteName: 'Site',
    spv: 'SPV',
    dre: 'https://example.com/dre.pdf',
  });
  assert.equal(ok.success, true);
  assert.equal(ok.data?.injectedPower, 250.5);
  assert.equal(ok.data?.debug, undefined);

  const withDebug = jobSchema.safeParse({ ...ok.data, debug: true });
  assert.equal(withDebug.success, true);
  assert.equal(withDebug.data?.debug, true);

  const ko = jobSchema.safeParse({ plantCode: '', dre: 'ftp://x' });
  assert.equal(ko.success, false);
});

test('la vidéo dépasse le plafond : fichier conservé, base64 omis', () => {
  const small = buildVideoPayload('/tmp/a.webm', Buffer.from('webm'), 10);
  assert.equal(small.videoBase64, Buffer.from('webm').toString('base64'));
  assert.equal(small.videoOmittedReason, undefined);

  const big = buildVideoPayload('/tmp/a.webm', Buffer.from('webm-trop-gros'), 4);
  assert.equal(big.videoBase64, undefined);
  assert.equal(big.videoBytes, Buffer.from('webm-trop-gros').length);
  assert.match(big.videoOmittedReason ?? '', /trop volumineuse/);
});
