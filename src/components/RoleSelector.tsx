import React, {useState} from 'react';
import {
  Ambulance,
  Car,
  Scale,
  ShieldCheck,
  Truck,
  UserCheck,
} from 'lucide-react';
import {AppRole, ROLE_LABELS} from '../types/libra';

interface RoleSelectorProps {
  onSelectRole: (role: AppRole) => void;
}

const ROLE_CARDS: Array<{
  role: AppRole;
  icon: React.ComponentType<{className?: string}>;
  accent: string;
}> = [
  {role: 'admin', icon: ShieldCheck, accent: 'text-[#004B9A]'},
  {role: 'client', icon: Car, accent: 'text-[#0088DC]'},
  {role: 'librador', icon: UserCheck, accent: 'text-[#004B9A]'},
  {role: 'grua', icon: Truck, accent: 'text-[#0088DC]'},
  {role: 'ambulancia', icon: Ambulance, accent: 'text-[#004B9A]'},
  {role: 'abogado', icon: Scale, accent: 'text-[#0088DC]'},
];

export const RoleSelector: React.FC<RoleSelectorProps> = ({onSelectRole}) => {
  const [logoSrc, setLogoSrc] = useState('/libralogo.png');

  return (
    <main className="min-h-screen w-full bg-[#F8FAFC] flex flex-col items-center justify-center px-4 py-8 sm:px-8 lg:px-12">
      <div className="w-full max-w-6xl flex flex-col items-center">
        {/* Unencapsulated institutional logo */}
        <img
          src={logoSrc}
          onError={() => setLogoSrc('https://appdesignproyectos.com/libralogo.png')}
          referrerPolicy="no-referrer"
          loading="eager"
          alt="Libra Asistencia Víal"
          className="h-20 sm:h-24 md:h-28 w-auto object-contain mb-10 sm:mb-12 select-none"
        />

        {/* Clean role cards: 2 columns mobile / 4 columns desktop, ONLY icon + role name */}
        <div className="w-full grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {ROLE_CARDS.map(({role, icon: Icon, accent}) => (
            <button
              key={role}
              type="button"
              onClick={() => onSelectRole(role)}
              className="group min-h-[144px] sm:min-h-[168px] w-full flex flex-col items-center justify-center gap-4 rounded-2xl bg-white border border-slate-200 px-4 py-6 text-center transition-all duration-150 hover:border-[#0088DC] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004B9A] active:scale-[0.98] cursor-pointer"
            >
              <Icon
                className={`w-10 h-10 sm:w-11 sm:h-11 ${accent} transition-transform duration-150 group-hover:scale-110`}
              />
              <span className="text-base sm:text-lg font-bold text-black tracking-tight">
                {ROLE_LABELS[role]}
              </span>
            </button>
          ))}
        </div>
      </div>
    </main>
  );
};
