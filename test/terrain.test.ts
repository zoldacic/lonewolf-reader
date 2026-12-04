import { describe, expect, it } from 'vitest';
import { choiceDirection, sectionTerrain, terrainOf } from '../src/lib/terrain';

describe('terrain', () => {
  it('reads where a section takes place', () => {
    expect(terrainOf('As you dash through the thickening trees, the forest grows dark.')).toBe('forest');
    expect(terrainOf('The floor of the cave is dry, and a tunnel leads on past the rocks.')).toBe('cave');
    expect(terrainOf('The ship leaves the harbour and heads out to sea.')).toBe('water');
    expect(terrainOf('You are sweating and your legs ache.')).toBeUndefined();
  });
  it('ignores the choices and fights', () => {
    const div = document.createElement('div');
    div.innerHTML = '<p>You stand in the great hall of the castle.</p><p class="choice">If you wish to enter the forest, turn to 2.</p>';
    expect(sectionTerrain(div)).toBe('castle');
  });
});

describe('choice directions', () => {
  it('reads compass points', () => {
    expect(choiceDirection('If you decide to go east, turn to 207.')).toEqual({ dir: 'E' });
    expect(choiceDirection('If you wish to go northwards, turn to 130.')).toEqual({ dir: 'N' });
    expect(choiceDirection('If you would rather continue towards the northeast, turn to 287.')).toEqual({ dir: 'NE' });
    expect(choiceDirection('If you take the southwest path, turn to 215.')).toEqual({ dir: 'SW' });
    expect(choiceDirection('If you wish to head north-west, turn to 3.')).toEqual({ dir: 'NW' });
  });
  it('reads left and right ways, not "points left"', () => {
    expect(choiceDirection('If you wish to take the left fork, turn to 155.')).toEqual({ side: -1 });
    expect(choiceDirection('If you wish to turn right, go to 146.')).toEqual({ side: 1 });
    expect(choiceDirection('If you have 10 or more ENDURANCE points left, turn to 80.')).toEqual({});
    expect(choiceDirection('If you wish to search the room, turn to 80.')).toEqual({});
  });
});
