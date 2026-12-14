/*
Copyright (C) 2025 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/

import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, X } from 'lucide-react';

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const RECOMMENDED_LENGTH = 15;
const GOOD_LENGTH = 12;
const PASSPHRASE_LENGTH = 20;

const COMMON_PASSWORDS = [
  'password',
  'passw0rd',
  'qwerty',
  'letmein',
  'welcome',
  'admin',
  'iloveyou',
  'monkey',
  'dragon',
  'abc123',
  '111111',
  '123123',
  '123456',
];
const COMMON_PASSWORD_SUFFIX_PATTERN = /^[\p{N}\p{P}\p{S}\s]*$/u;
const STRAIGHT_RUNS = [
  '0123456789',
  'abcdefghijklmnopqrstuvwxyz',
  'qwertyuiop',
  'asdfghjkl',
  'zxcvbnm',
];
const LOWERCASE_PATTERN = /\p{Ll}/u;
const UPPERCASE_PATTERN = /\p{Lu}/u;
const DIGIT_PATTERN = /\p{N}/u;
const SYMBOL_PATTERN = /[\p{P}\p{S}]/u;

const STRENGTH_LABELS = {
  0: '密码强度：未输入',
  1: '密码强度：弱',
  2: '密码强度：一般',
  3: '密码强度：良好',
  4: '密码强度：强',
};

const RULE_LABELS = {
  length: '8–128 个字符',
  long: '15 个或以上字符',
  case: '包含大小写字母',
  digit: '包含数字',
  symbol: '包含符号',
};

const METER_TONES = {
  0: { bar: 'bg-gray-300', text: 'text-gray-500' },
  1: { bar: 'bg-red-500', text: 'text-red-600' },
  2: { bar: 'bg-amber-500', text: 'text-amber-600' },
  3: { bar: 'bg-sky-500', text: 'text-sky-600' },
  4: { bar: 'bg-emerald-500', text: 'text-emerald-600' },
};

const countPasswordCharacters = (password) => [...password].length;

const isGuessablePassword = (password) => {
  const lowercase = password.toLowerCase();
  const isCommon = COMMON_PASSWORDS.some(
    (common) =>
      lowercase.startsWith(common) &&
      COMMON_PASSWORD_SUFFIX_PATTERN.test(lowercase.slice(common.length)),
  );
  if (isCommon) return true;
  const characters = [...lowercase];
  if (characters.length < 4) return false;
  if (characters.every((character) => character === characters[0])) {
    return true;
  }
  for (const run of STRAIGHT_RUNS) {
    const positions = characters.map((character) => run.indexOf(character));
    if (positions.includes(-1)) continue;
    for (const step of [1, run.length - 1]) {
      const straight = positions.every(
        (position, index) =>
          index === 0 ||
          position === (positions[index - 1] + step) % run.length,
      );
      if (straight) return true;
    }
  }
  return false;
};

const getPasswordScore = (characterCount, acceptable, variety) => {
  if (characterCount === 0) return 0;
  if (!acceptable) return 1;
  if (characterCount < GOOD_LENGTH) return variety >= 2 ? 2 : 1;
  if (characterCount < RECOMMENDED_LENGTH) {
    return variety >= 3 ? 3 : 2;
  }
  return characterCount >= PASSPHRASE_LENGTH || variety >= 2 ? 4 : 3;
};

export const evaluatePasswordStrength = (password) => {
  const characterCount = countPasswordCharacters(password || '');
  let lengthState = 'valid';
  if (characterCount === 0) lengthState = 'empty';
  else if (characterCount < MIN_PASSWORD_LENGTH) lengthState = 'too-short';
  else if (characterCount > MAX_PASSWORD_LENGTH) lengthState = 'too-long';
  const meetsRequirements = lengthState === 'valid';
  const hasLowercase = LOWERCASE_PATTERN.test(password || '');
  const hasUppercase = UPPERCASE_PATTERN.test(password || '');
  const hasDigit = DIGIT_PATTERN.test(password || '');
  const hasSymbol = SYMBOL_PATTERN.test(password || '');
  const variety = [hasLowercase, hasUppercase, hasDigit, hasSymbol].filter(
    Boolean,
  ).length;
  const guessable = isGuessablePassword(password || '');
  const score = getPasswordScore(
    characterCount,
    meetsRequirements && !guessable,
    variety,
  );
  return {
    score,
    labelKey: STRENGTH_LABELS[score],
    guessable,
    meetsRequirements,
    characterCount,
    lengthState,
    rules: [
      { id: 'length', met: meetsRequirements },
      { id: 'long', met: characterCount >= RECOMMENDED_LENGTH },
      { id: 'case', met: hasLowercase && hasUppercase },
      { id: 'digit', met: hasDigit },
      { id: 'symbol', met: hasSymbol },
    ],
  };
};

const PasswordStrength = ({ value = '', className = '' }) => {
  const { t } = useTranslation();
  const strength = useMemo(() => evaluatePasswordStrength(value), [value]);
  const tone = METER_TONES[strength.score];
  const hasValue = Boolean(value);

  return (
    <div className={`w-full ${className}`}>
      <div
        role='meter'
        aria-label={t('密码强度')}
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={strength.score}
        aria-valuetext={t(strength.labelKey)}
        className='grid grid-cols-4 gap-1.5'
      >
        {[1, 2, 3, 4].map((segment) => (
          <div
            key={segment}
            className='h-1.5 rounded-full bg-gray-200 overflow-hidden'
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                segment <= strength.score ? tone.bar : 'bg-transparent'
              }`}
            />
          </div>
        ))}
      </div>

      <div className='mt-1.5 flex items-center justify-between gap-2 text-xs'>
        <span className={`font-medium ${tone.text}`}>
          {t(strength.labelKey)}
        </span>
        {hasValue && (
          <span
            className={
              strength.meetsRequirements
                ? 'text-emerald-600'
                : 'text-red-500'
            }
          >
            {t(
              strength.meetsRequirements
                ? '密码要求已满足'
                : '密码要求未满足',
            )}
          </span>
        )}
      </div>

      {strength.guessable && (
        <p className='mt-1 text-xs text-amber-600'>
          {t('密码过于简单，容易被猜到')}
        </p>
      )}

      {hasValue && (
        <ul className='mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1'>
          {strength.rules.map((rule) => {
            const RuleIcon = rule.met ? Check : X;
            return (
              <li
                key={rule.id}
                className='flex items-center gap-1.5 text-xs text-gray-500'
              >
                <RuleIcon
                  size={12}
                  strokeWidth={2.5}
                  className={`flex-shrink-0 ${
                    rule.met ? 'text-emerald-600' : 'text-gray-400'
                  }`}
                />
                <span className={rule.met ? 'text-gray-700' : ''}>
                  {t(RULE_LABELS[rule.id])}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default PasswordStrength;
