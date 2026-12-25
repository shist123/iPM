// Writes the two shortcuts, unsigned, as XML property lists in dist/unsigned/. No dependencies, same bytes every run.
// Run after scripts/build.mjs. .github/workflows/sign-shortcuts.yml signs them on a Mac.
// The format is not published by Apple. Each action below names what its identifier and keys were taken from:
//   Cherri    github.com/electrikmilk/cherri (compiler): shortcut.go, shortcutgen.go, actions/*.cherri
//   SJS       github.com/joshfarrant/shortcuts-js: src/actions/*.ts
//   SP        github.com/viticci/shortcuts-playground-plugin: VARIABLES, CONTROL_FLOW, PARAMETER_TYPES, golden-shortcuts
//   Export-A  github.com/hanstzou/siri-shortcuts: xml/Backup:Restore.shortcut (decoded real shortcut)
//   Export-B  github.com/cubbage/travelator: README.json (decoded real shortcut)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** File names decide the installed names, and the page runs "iVault Save" by name. Keep the space. */
export const NAMES = ['iVault.shortcut', 'iVault Save.shortcut'];

const MARK = '\uFFFC'; // stands for a variable inside a text
const id = (n) => `6F1A2B3C-0000-4000-8000-${String(n).padStart(12, '0')}`;
const action = (name, params) => ({ WFWorkflowActionIdentifier: 'is.workflow.actions.' + name, WFWorkflowActionParameters: params });

/* A reference to an earlier result. `asText` makes a file or clipboard item go in as its text:
   WFCoercionVariableAggrandizement / CoercionItemClass (SP VARIABLES; Cherri shortcutgen.go). */
const output = (from, asText) => ({
  Type: 'ActionOutput', OutputUUID: from.uuid, OutputName: from.name,
  ...(asText ? { Aggrandizements: [{ Type: 'WFCoercionVariableAggrandizement', CoercionItemClass: 'WFStringContentItem' }] } : {}),
});
/* One variable as a whole parameter (SP VARIABLES; Export-B WFInput). */
const attachment = (value) => ({ Value: value, WFSerializationType: 'WFTextTokenAttachment' });
/* Text with variables. Keys are "{offset, 1}" in UTF-16 units, which is what String.length counts
   (Cherri shortcutgen.go mapInlineVariables; Export-B WFFileDestinationPath). */
export function tokens(...pieces) {
  let string = '';
  const attachmentsByRange = {};
  for (const piece of pieces) {
    if (typeof piece === 'string') { string += piece; continue; }
    attachmentsByRange[`{${string.length}, 1}`] = piece;
    string += MARK;
  }
  return { Value: { string, attachmentsByRange }, WFSerializationType: 'WFTextTokenString' };
}

/* "Name the result": CustomOutputName (Export-B). */
const result = (n, name) => ({ uuid: id(n), name, keys: { UUID: id(n), CustomOutputName: name } });

/* Get File: documentpicker.open with WFGetFilePath, WFShowFilePicker, WFFileErrorIfNotFound (Export-A; Cherri
   documents.cherri). No WFFolder means the Shortcuts folder, as in Export-A. */
const getFile = (out, path) => action('documentpicker.open',
  { ...out.keys, WFGetFilePath: path, WFShowFilePicker: false, WFFileErrorIfNotFound: false });
/* Text: gettext, WFTextActionText (Cherri basic.cherri; SP ACTIONS). */
const text = (out, value) => action('gettext', { ...out.keys, WFTextActionText: value });
/* Open URLs: openurl, WFInput (Cherri web.cherri). */
const openUrl = (from) => action('openurl', { WFInput: attachment(output(from)) });
/* Get Clipboard: getclipboard, no settings (SJS getClipboard.ts). */
const getClipboard = (out) => action('getclipboard', { ...out.keys });
/* If / Otherwise / End If: conditional, one GroupingIdentifier, WFControlFlowMode 0/1/2 (SP CONTROL_FLOW). WFCondition 8
   is "begins with" (Cherri shortcut.go; SP). WFInput wraps the variable as Type "Variable" (SP golden shortcuts). */
const GROUP = id(100);
const ifBeginsWith = (from, value) => action('conditional', {
  GroupingIdentifier: GROUP, WFControlFlowMode: 0, WFCondition: 8, WFConditionalActionString: value,
  WFInput: { Type: 'Variable', Variable: attachment(output(from, true)) },
});
const otherwise = () => action('conditional', { GroupingIdentifier: GROUP, WFControlFlowMode: 1 });
const endIf = () => action('conditional', { UUID: id(101), GroupingIdentifier: GROUP, WFControlFlowMode: 2 });
/* Format Date: format.date, WFDateFormatStyle "Custom" with the pattern in WFDateFormat (Cherri calendar.cherri; the
   same pair in Export-B). WFDate is a CurrentDate attachment (SP PARAMETER_TYPES). */
const formatNow = (out, pattern) => action('format.date',
  { ...out.keys, WFDateFormatStyle: 'Custom', WFDateFormat: pattern, WFDate: attachment({ Type: 'CurrentDate' }) });
/* Save File: documentpicker.save with WFInput, WFAskWhereToSave, WFFileDestinationPath, WFSaveFileOverwrite
   (Export-A; Export-B; Cherri documents.cherri). The path is relative to the Shortcuts folder. */
const saveFile = (from, path, overwrite) => action('documentpicker.save',
  { WFInput: attachment(output(from, true)), WFAskWhereToSave: false, WFFileDestinationPath: path, WFSaveFileOverwrite: overwrite });
/* Show Alert without Cancel: alert, WFAlertActionMessage, WFAlertActionCancelButtonShown (Cherri basic.cherri; SJS). */
const alert = (message) => action('alert', { WFAlertActionMessage: message, WFAlertActionCancelButtonShown: false });

/* Top-level keys: SP PLIST_FORMAT and Cherri shortcutgen.go. Minimum version 900 is what both write. */
const workflow = (actions, color, inputs) => ({
  WFWorkflowActions: actions,
  WFWorkflowClientVersion: '2700.0.4',
  WFWorkflowHasOutputFallback: false,
  WFWorkflowHasShortcutInputVariables: false,
  WFWorkflowIcon: { WFWorkflowIconGlyphNumber: 61440, WFWorkflowIconStartColor: color },
  WFWorkflowImportQuestions: [],
  WFWorkflowInputContentItemClasses: inputs,
  WFWorkflowMinimumClientVersion: 900,
  WFWorkflowMinimumClientVersionString: '900',
  WFWorkflowOutputContentItemClasses: [],
  WFWorkflowTypes: [],
});

/** "iVault": the app travels inside the shortcut, so there is no app file to swap and no hash to check. */
export function openShortcut(app) {
  const appText = result(1, 'AppFile'), vault = result(2, 'VaultFile'), address = result(3, 'Address');
  return workflow([
    text(appText, app),
    getFile(vault, 'ivault-vault.txt'),
    text(address, tokens(output(appText), '#', output(vault, true))),
    openUrl(address),
  ], 463140863, []);
}

/** "iVault Save": the nine actions of docs/SHORTCUTS.md. */
export function saveShortcut() {
  const copied = result(11, 'CopiedText'), stamp = result(12, 'SaveStamp');
  return workflow([
    getClipboard(copied),
    ifBeginsWith(copied, 'IVAULT1.'),
    formatNow(stamp, 'yyyy-MM-dd-HHmmss'),
    saveFile(copied, tokens('ivault-copy-', output(stamp), '.txt'), false),
    saveFile(copied, 'ivault-vault.txt', true),
    alert('Saved'),
    otherwise(),
    alert('Not saved'),
    endIf(),
  ], 4282601983, ['WFStringContentItem']);
}

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function xml(value, pad) {
  if (typeof value === 'string') return `${pad}<string>${escape(value)}</string>`;
  if (typeof value === 'boolean') return `${pad}<${value}/>`;
  if (Number.isInteger(value)) return `${pad}<integer>${value}</integer>`;
  const list = Array.isArray(value);
  const tag = list ? 'array' : 'dict';
  const inner = list ? value.map((v) => xml(v, pad + '\t'))
    : Object.entries(value).map(([k, v]) => `${pad}\t<key>${escape(k)}</key>\n${xml(v, pad + '\t')}`);
  return inner.length ? `${pad}<${tag}>\n${inner.join('\n')}\n${pad}</${tag}>` : `${pad}<${tag}/>`;
}

export const plist = (value) => '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n' +
  `<plist version="1.0">\n${xml(value, '')}\n</plist>\n`;

/** @returns {Object<string, string>} file name to file text */
export const generate = (app) => ({ [NAMES[0]]: plist(openShortcut(app)), [NAMES[1]]: plist(saveShortcut()) });

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const dist = new URL('../dist/', import.meta.url);
  mkdirSync(new URL('unsigned/', dist), { recursive: true });
  for (const [name, body] of Object.entries(generate(readFileSync(new URL('ivault-app.txt', dist), 'utf8')))) {
    writeFileSync(new URL('unsigned/' + name, dist), body);
    console.log(`wrote dist/unsigned/${name} (${Buffer.byteLength(body)} bytes)`);
  }
}
