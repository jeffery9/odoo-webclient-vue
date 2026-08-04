import { describe, test, expect } from 'vitest';
import { checkModelChatterSupport } from '../../src/components/OdooCollaborationDock.js';

describe('Model Capability Discovery Suite', () => {
  test('should validate models based on message_ids relation target', () => {
    const validFields = {
      message_ids: { relation: 'mail.message' },
      message_follower_ids: { relation: 'mail.followers' }
    };
    const invalidFields = {
      message_ids: { relation: 'some.other.model' }
    };
    expect(checkModelChatterSupport(validFields)).toBe(true);
    expect(checkModelChatterSupport(invalidFields)).toBe(false);
  });
});
