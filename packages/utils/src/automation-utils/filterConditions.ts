import type { FilterCondition, FilterRule } from 'ontime-types';

import { getPropertyFromPath } from '../common/objectUtils.js';

/**
 * Checks whether the filter conditions are met
 */
export function testConditions(filters: readonly FilterCondition[], filterRule: FilterRule, store: object): boolean {
  if (filters.length === 0) {
    return true;
  }

  if (filterRule === 'all') {
    return filters.every((filter) => evaluateCondition(filter, store));
  }

  return filters.some((filter) => evaluateCondition(filter, store));
}

/** A project file can have conditions which the editor would not save, eg: with a number as the value */
export function isValidCondition(condition: unknown): condition is FilterCondition {
  return (
    typeof condition === 'object' &&
    condition !== null &&
    'field' in condition &&
    typeof condition.field === 'string' &&
    'value' in condition &&
    typeof condition.value === 'string'
  );
}

/** An invalid condition is never met */
export function evaluateCondition(filter: FilterCondition, store: object): boolean {
  if (!isValidCondition(filter)) return false;

  const { field, operator, value } = filter;
  const lowerCasedValue = value.toLowerCase();
  const fieldValue = getPropertyFromPath(field, store);

  // if value is empty string, the user could be meaning to check if the value does not exist
  // we use loose equality to be able to check for converted values (eg '10' == 10)
  switch (operator) {
    case 'equals':
      return isEquivalent(fieldValue, lowerCasedValue);
    case 'not_equals':
      return !isEquivalent(fieldValue, lowerCasedValue);
    case 'greater_than':
      return isGreaterThan(fieldValue, value);
    case 'less_than':
      return isLessThan(fieldValue, value);
    case 'contains':
      return isContained(fieldValue, lowerCasedValue);
    case 'not_contains':
      return !isContained(fieldValue, lowerCasedValue);
    default: {
      operator satisfies never;
      return false;
    }
  }
}

function isEquivalent(a: unknown, b: string): boolean {
  // handle the case where we are comparing boolean strings
  if (typeof a === 'boolean') {
    return isBooleanEquals(a, b);
  }
  // make string comparisons case insensitive
  if (typeof a === 'string') {
    return a.toLowerCase() === b;
  }
  // overload the edge case where we use empty string to check if a value does not exist
  // this also avoids the case where 0 == ''
  if (b === '') {
    return a === null || a === undefined;
  }
  return a == b;
}

function isContained(a: unknown, b: string): boolean {
  // handle the case where we are comparing boolean strings
  if (typeof a === 'boolean') {
    return false;
  }
  // make string comparisons case insensitive
  if (typeof a === 'string') {
    return a.toLowerCase().includes(b);
  }
  if (typeof a === 'number') {
    return a.toString().toLowerCase().includes(b);
  }
  return false;
}

/**
 * Utility encapsulates logic for comparing two strings which may encode numbers
 * @example isGreaterThan('10', '5') // true
 * @example isGreaterThan('5', '10') // false
 * @example isGreaterThan('Ontime', 'Cool') // false
 */
function isGreaterThan(a: unknown, b: string): boolean {
  // If either value is not a number, there is no logical comparison to be made
  if (typeof a !== 'number') {
    return false;
  }

  const bValue = Number(b);
  if (isNaN(bValue)) {
    return false;
  }

  return a > bValue;
}

/**
 * Utility encapsulates logic for comparing two strings which may encode numbers
 * @example isLessThan('10', '5') // false
 * @example isLessThan('5', '10') // true
 * @example isLessThan('Ontime', 'Cool') // false
 */
function isLessThan(a: unknown, b: string): boolean {
  // If either value is not a number, there is no logical comparison to be made
  if (typeof a !== 'number') {
    return false;
  }

  const bValue = Number(b);
  if (isNaN(bValue)) {
    return false;
  }

  return a < bValue;
}

/**
 * Utility encapsulates logic for comparing two strings which may encode booleans
 * @example isBooleanEquals(true, 'true') // true
 * @example isBooleanEquals(true, 'false') // false
 * @example isBooleanEquals(true, 'something') // false
 */
function isBooleanEquals(a: boolean, b: string): boolean {
  if (b === 'true') {
    return a === true;
  }

  if (b === 'false') {
    return a === false;
  }
  return false;
}
