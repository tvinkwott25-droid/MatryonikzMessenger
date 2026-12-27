const SPECIAL_CHARACTERS = '!@#$%';

const COMMON_WEAK_PARTS = [
  'password',
  'passw0rd',
  'qwerty',
  'asdfgh',
  'zxcvbn',
  'welcome',
  'letmein',
  'admin',
  'iloveyou',
  'monkey',
  'dragon',
  'secret',
  'пароль',
  'привет',
];

function normalize(value: string): string {
  return value.toLocaleLowerCase().replace(/[^a-zа-яё0-9]/gi, '');
}

function hasSequentialRun(value: string, runLength = 4): boolean {
  const normalized = normalize(value);
  for (let i = 0; i <= normalized.length - runLength; i++) {
    const slice = normalized.slice(i, i + runLength);
    let ascending = true;
    let descending = true;
    for (let j = 1; j < slice.length; j++) {
      const difference = slice.charCodeAt(j) - slice.charCodeAt(j - 1);
      if (difference !== 1) ascending = false;
      if (difference !== -1) descending = false;
    }
    if (ascending || descending) return true;
  }
  return false;
}

export function validatePasswordStrength(password: string, personalData: string[] = []): string | null {
  if (password.length < 12 || password.length > 16) {
    return 'Пароль должен содержать от 12 до 16 символов';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Добавьте хотя бы одну заглавную латинскую букву';
  }
  if (!/[a-z]/.test(password)) {
    return 'Добавьте хотя бы одну строчную латинскую букву';
  }
  if (!/[0-9]/.test(password)) {
    return 'Добавьте хотя бы одну цифру';
  }
  if (!SPECIAL_CHARACTERS.split('').some(character => password.includes(character))) {
    return `Добавьте специальный знак: ${SPECIAL_CHARACTERS}`;
  }

  const normalizedPassword = normalize(password);
  if (COMMON_WEAK_PARTS.some(part => normalizedPassword.includes(normalize(part)))) {
    return 'Не используйте простые слова и часто встречающиеся пароли';
  }
  if (hasSequentialRun(password) || /(.)\1{3,}/.test(password)) {
    return 'Не используйте последовательности или повторяющиеся символы';
  }

  const personalParts = personalData
    .flatMap(value => {
      const normalized = normalize(value);
      const parts = value.toLocaleLowerCase().split(/[^a-zа-яё0-9]+/i).map(normalize);
      return [normalized, ...parts];
    })
    .filter(part => part.length >= 3);
  if (personalParts.some(part => normalizedPassword.includes(part))) {
    return 'Пароль не должен содержать логин или личные данные';
  }

  return null;
}

export function isStrongPassword(password: string, personalData: string[] = []): boolean {
  return validatePasswordStrength(password, personalData) === null;
}