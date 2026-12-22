import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AI_MODEL, loadApiKey, parseAiRecap, recapInput, recapKey, writeApiKey } from '../src/lib/airecap';
import { newCharacter } from '../src/lib/character';
import { parseGamebook } from '../src/lib/gamebook';
import { emptySave, goTo } from '../src/lib/storage';

const gb = parseGamebook(readFileSync(join(__dirname, 'fixtures/minibook.htm'), 'utf8'));

describe('AI recap', () => {
  const save = goTo(goTo({ ...emptySave('01fftd', 'sect1'), character: newCharacter('kai', 15, 25) }, 'sect2'), 'sect3');

  it('gives Claude the sections in full, the choices taken and the chart', () => {
    const input = recapInput(gb, 'Flight from the Dark', save)!;
    expect(input).toContain('Book: Flight from the Dark');
    expect(input).toContain('--- Section 1 ---');
    expect(input).toContain('The reader chose: "If you wish to fight, turn to 2."');
    expect(input).toContain('A Kraan attacks!');
    expect(input).toContain('--- Section 3 (where the reader is now');
    expect(input).toContain('ENDURANCE 25/25');
    expect(input.indexOf('Section 1')).toBeLessThan(input.indexOf('Section 2'));
  });
  it('has nothing to recap before the adventure gets going', () => {
    expect(recapInput(gb, 'X', emptySave('01fftd', 'sect1'))).toBeUndefined();
  });
  it('uses Haiku', () => {
    expect(AI_MODEL).toBe('claude-haiku-5-5');
  });
  it('tells recaps apart by place and steps taken', () => {
    expect(recapKey(save)).toBe('sect3|2');
  });
  it('keeps the key in its own entry, and removes it when cleared', () => {
    writeApiKey('  sk-ant-test  ');
    expect(loadApiKey()).toBe('sk-ant-test');
    expect(localStorage.getItem('lwr.settings')).toBeNull();
    writeApiKey('');
    expect(loadApiKey()).toBe('');
  });
});

describe('Claude’s recap by section', () => {
  it('reads one line per section and the Now line', () => {
    expect(parseAiRecap('§12 | Ambush at the Bridge | You fought off the Giaks.\n**§13 | The Healer | He restored you.**\nNow | At the Gate | You stand before the city.')).toEqual({
      steps: [{ number: 12, subtitle: 'Ambush at the Bridge', text: 'You fought off the Giaks.' }, { number: 13, subtitle: 'The Healer', text: 'He restored you.' }],
      now: { subtitle: 'At the Gate', text: 'You stand before the city.' },
    });
    expect(parseAiRecap('Previously, you crossed the river.')).toBeUndefined();
  });
});
