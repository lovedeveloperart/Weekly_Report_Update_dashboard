import { FlatCompat } from '@eslint/eslintrc';

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

const config = [
  { ignores: ['.netlify/**', '.next/**', 'node_modules/**', 'next-env.d.ts', 'src/types/database.gen.ts', '.superpowers/**'] },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  { files: ['tests/**'], rules: { '@typescript-eslint/no-explicit-any': 'off' } },
];

export default config;
