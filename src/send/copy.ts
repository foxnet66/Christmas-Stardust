import basic from './basic.json'
import other from './other.json'
import { locale } from '../i18n'
const translations: Record<string, typeof basic.en> = { ...basic, ...other }
export const say = (key: keyof typeof basic.en) => (translations[locale] || basic.en)[key]
