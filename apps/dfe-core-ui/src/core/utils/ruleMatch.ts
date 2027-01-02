import { isMatchGroup } from '@/core/components/MatchCriteriaInput/WhenMatch/WhenMatch.helpers';
import { TMatchFormNode } from '@/core/components/MatchCriteriaInput/WhenMatch/WhenMatch.types';
import { components } from '@repo/dfe-engine-types';
import { isEqual } from 'lodash';

export type TRuleCondition = components['schemas']['RuleCondition'];

const ruleOperator = (
  operator: TMatchFormNode['operator'],
): TRuleCondition['operator'] =>
  operator && operator !== 'always' ? operator : 'equals';

/** An item the comma-separated text could not carry as it is. */
const needsQuotes = (item: string) =>
  /[,"]/.test(item) || item !== item.trim() || item === '';

const listItem = (item: unknown) => {
  const text = String(item);
  return needsQuotes(text) ? JSON.stringify(text) : text;
};

const LIST_ITEM = /\s*"(?:[^"\\]|\\.)*"\s*(?=,|$)|[^,]+/g;

/** A quoted item is read back whole. Quotes around a plain word are the user's own. */
const readListItem = (token: string) => {
  const text = token.trim();
  if (!text.startsWith('"')) return text;
  try {
    const item: unknown = JSON.parse(text);
    return typeof item === 'string' && needsQuotes(item) ? item : text;
  } catch {
    return text;
  }
};

const matchValue = (value: TRuleCondition['value']): string => {
  if (value == null) return '';
  if (Array.isArray(value)) return value.map(listItem).join(', ');
  return String(value);
};

const ORDER_OPERATORS = new Set(['lt', 'lte', 'gt', 'gte']);
const NUMBER = /^-?\d+(\.\d+)?$/;

/** The typed text as the kind of value its operator takes. */
const operandOf = (
  operator: TRuleCondition['operator'],
  text: string,
): TRuleCondition['value'] => {
  if (operator === 'exists') return undefined;
  if (operator === 'in') {
    return (text.match(LIST_ITEM) ?? [])
      .filter((token) => token.trim())
      .map(readListItem);
  }
  const trimmed = text.trim();
  if (!operator || !ORDER_OPERATORS.has(operator) || !NUMBER.test(trimmed)) {
    return text;
  }
  const number = Number(trimmed);
  // Past 2^53 a number is rounded or infinite, so it goes as typed.
  return Math.abs(number) > Number.MAX_SAFE_INTEGER ? text : number;
};

/** The form tree as the rule API's match, where `negate` is always a boolean. */
export const toApiMatch = (node: TMatchFormNode): TRuleCondition => {
  const negate = !!node.negate;
  if (node.join === 'all' || node.join === 'any') {
    return { negate, [node.join]: (node.parts ?? []).map(toApiMatch) };
  }
  const field = node.field ?? '';
  const operator = ruleOperator(node.operator);
  const text = node.value ?? '';
  const { stored } = node;
  // A test left unedited keeps the type its value was stored with.
  const unedited =
    stored &&
    stored.field === field &&
    stored.operator === operator &&
    matchValue(stored.value) === text;
  return {
    negate,
    field,
    operator,
    value: unedited ? stored.value : operandOf(operator, text),
  };
};

/** A plain group of one condition saves as that condition. */
export const toApiRootMatch = (node: TMatchFormNode): TRuleCondition => {
  const onlyPart = node.parts?.length === 1 ? node.parts[0] : undefined;
  if (
    isMatchGroup(node) &&
    !node.negate &&
    onlyPart &&
    !isMatchGroup(onlyPart)
  ) {
    return toApiMatch(onlyPart);
  }
  return toApiMatch(node);
};

/** The rule API's match as the form's tree. */
export const fromApiMatch = (match: TRuleCondition): TMatchFormNode => {
  const negate = match.negate ? { negate: true } : {};
  if (match.all?.length) {
    return { join: 'all', parts: match.all.map(fromApiMatch), ...negate };
  }
  if (match.any?.length) {
    return { join: 'any', parts: match.any.map(fromApiMatch), ...negate };
  }
  const field = match.field ?? '';
  const operator = match.operator ?? 'equals';
  const value = matchValue(match.value);
  // Kept only where the text alone wouldn't give the stored value back.
  const stored = isEqual(operandOf(operator, value), match.value)
    ? {}
    : { stored: { field, operator, value: match.value } };
  return { field, operator, value, ...negate, ...stored };
};

/** A negated single condition opens as a group of one, where its Not box is. */
export const fromApiRootMatch = (match: TRuleCondition): TMatchFormNode => {
  const node = fromApiMatch(match);
  return !isMatchGroup(node) && node.negate
    ? { join: 'all', parts: [node] }
    : node;
};
