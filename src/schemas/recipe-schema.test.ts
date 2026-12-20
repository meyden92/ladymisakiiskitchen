import { describe, expect, test } from 'bun:test';
import { recipeInputSchema } from './recipe-schema';

describe('recipeInputSchema', () => {
  test('takes a Grundportionenzahl only as far as a visitor can scale', () => {
    const baseServings = recipeInputSchema.shape.baseServings;
    expect(baseServings.safeParse(50).success).toBe(true);
    expect(baseServings.safeParse(51).error?.issues[0]?.message).toBe('Die Grundportionenzahl darf höchstens 50 sein.');
  });
});
