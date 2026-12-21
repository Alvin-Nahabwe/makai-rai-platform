import './auth.css';

/**
 * AuthCard (./AuthCardBase.tsx) with the door pages' card sheet, ./auth.css: the footer's rules, the password toggle's
 * (which /change-password draws without PasswordField) and those of the question about another account's text.
 * S-04 draws none of them and imports ./AuthCardBase itself (the lean frame).
 */
export { AuthCard, type AuthCardProps } from './AuthCardBase';
