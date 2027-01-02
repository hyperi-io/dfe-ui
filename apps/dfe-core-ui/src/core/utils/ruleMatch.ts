import { isMatchGroup } from '@/core/components/MatchCriteriaInput/WhenMatch/WhenMatch.helpers';
import { TMatchFormNode } from '@/core/components/MatchCriteriaInput/WhenMatch/WhenMatch.types';
import { components } from '@repo/dfe-engine-types';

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

type TStoredValues = Map<string, TRuleCondition['value'][]>;

const testKey = (
  field: string,
  operator: TRuleCondition['operator'],
  text: string,
) => JSON.stringify([field, operator, text]);

/** Each stored test's values in document order, by the text the form shows for it. */
const storedValues = (
  match?: TRuleCondition | null,
  found: TStoredValues = new Map(),
): TStoredValues => {
  [...(match?.all ?? []), ...(match?.any ?? [])].forEach((part) =>
    storedValues(part, found),
  );
  if (match?.field) {
    const key = testKey(
      match.field,
      match.operator ?? 'equals',
      matchValue(match.value),
    );
    found.set(key, [...(found.get(key) ?? []), match.value]);
  }
  return found;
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
  // A whole number past 2^53 would be rounded, so it goes as typed.
  return Number.isInteger(number) && !Number.isSafeInteger(number)
    ? text
    : number;
};

/** The form tree as the rule API's match. `negate` is always a boolean, and a test left unedited keeps the type its value was stored with. */
export const toApiMatch = (
  node: TMatchFormNode,
  stored: TStoredValues = new Map(),
): TRuleCondition => {
  const negate = !!node.negate;
  if (node.join === 'all' || node.join === 'any') {
    return {
      negate,
      [node.join]: (node.parts ?? []).map((part) => toApiMatch(part, stored)),
    };
  }
  const field = node.field ?? '';
  const operator = ruleOperator(node.operator);
  const text = node.value ?? '';
  const kept = stored.get(testKey(field, operator, text));
  // Two tests that read alike take their stored values in turn.
  const value = kept && (kept.length > 1 ? kept.shift() : kept[0]);
  return {
    negate,
    field,
    operator,
    value: kept ? value : operandOf(operator, text),
  };
};

/** A plain group of one condition saves as that condition. */
export const toApiRootMatch = (
  node: TMatchFormNode,
  storedMatch?: TRuleCondition | null,
): TRuleCondition => {
  const stored = storedValues(storedMatch);
  const onlyPart = node.parts?.length === 1 ? node.parts[0] : undefined;
  if (
    isMatchGroup(node) &&
    !node.negate &&
    onlyPart &&
    !isMatchGroup(onlyPart)
  ) {
    return toApiMatch(onlyPart, stored);
  }
  return toApiMatch(node, stored);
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
  return {
    field: match.field ?? '',
    operator: match.operator ?? 'equals',
    value: matchValue(match.value),
    ...negate,
  };
};

/** A negated single condition opens as a group of one, where its Not box is. */
export const fromApiRootMatch = (match: TRuleCondition): TMatchFormNode => {
  const node = fromApiMatch(match);
  return !isMatchGroup(node) && node.negate
    ? { join: 'all', parts: [node] }
    : node;
};
