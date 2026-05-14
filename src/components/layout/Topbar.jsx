import { Menu } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'

export default function Topbar({ title, onMenuClick }) {
  const { i18n, t } = useTranslation()
  const { profile, signOut } = useAuth()

  function toggleLang() {
    const next = i18n.language === 'en' ? 'ar' : 'en'
    i18n.changeLanguage(next)
    document.documentElement.dir  = next === 'ar' ? 'rtl' : 'ltr'
    document.documentElement.lang = next
  }

  const initials = profile?.full_name
    ? profile.full_name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
    : 'U'

  return (
    <header className="flex items-center gap-3 px-4 py-2.5 border-b border-gray-200 bg-white flex-shrink-0">
      {/* Mobile hamburger */}
      <button
        onClick={onMenuClick}
        className="lg:hidden p-1 rounded-md text-gray-500 hover:bg-gray-100"
      >
        <Menu size={16} />
      </button>

      <span className="text-sm font-medium text-gray-900 flex-1 truncate">{title}</span>

      <div className="flex items-center gap-2">
        {/* Language toggle */}
        <button
          onClick={toggleLang}
          className="h-7 px-2.5 border border-gray-200 rounded-lg text-[11px] text-gray-600 hover:bg-gray-50 font-medium"
        >
          {i18n.language === 'en' ? 'عربي' : 'English'}
        </button>

        {/* Role badge */}
        {profile?.role && (
          <span className="hidden sm:inline text-[10px] px-2 py-0.5 bg-green-50 text-green-700 rounded-lg font-medium capitalize">
            {profile.role}
          </span>
        )}

        {/* Avatar */}
        <div className="w-7 h-7 rounded-full bg-teal-100 flex items-center justify-center text-[10px] font-medium text-teal-800">
          {initials}
        </div>

        {/* Sign out */}
        <button
          onClick={signOut}
          className="text-[11px] text-gray-400 hover:text-red-500 transition-colors hidden sm:block"
        >
          {t('common.sign_out')}
        </button>
      </div>
    </header>
  )
}
