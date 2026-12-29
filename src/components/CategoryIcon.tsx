import React from 'react';
import {
  Baby,
  Briefcase,
  Car,
  Coffee,
  CreditCard,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Layers,
  PiggyBank,
  Receipt,
  ShoppingBag,
  Smartphone,
  Store,
  TrendingUp,
  Utensils,
  Wallet,
  Wrench,
} from 'lucide-react';

export const CATEGORY_ICON_OPTIONS = [
  'Car',
  'Utensils',
  'Home',
  'Receipt',
  'HeartPulse',
  'Baby',
  'GraduationCap',
  'Layers',
  'Briefcase',
  'Store',
  'TrendingUp',
  'ShoppingBag',
  'Coffee',
  'CreditCard',
  'Gift',
  'PiggyBank',
  'Smartphone',
  'Wallet',
  'Wrench',
] as const;

export const CATEGORY_COLOR_OPTIONS = [
  '#0D9488',
  '#14B8A6',
  '#0F766E',
  '#059669',
  '#0284C7',
  '#4F46E5',
  '#D97706',
  '#E11D48',
  '#7C3AED',
  '#475569',
];

const ICON_MAP: Record<string, React.ComponentType<{className?: string; style?: React.CSSProperties}>> = {
  Car,
  Utensils,
  Home,
  Receipt,
  HeartPulse,
  Baby,
  GraduationCap,
  Layers,
  Briefcase,
  Store,
  TrendingUp,
  ShoppingBag,
  Coffee,
  CreditCard,
  Gift,
  PiggyBank,
  Smartphone,
  Wallet,
  Wrench,
};

interface CategoryIconProps {
  name: string;
  className?: string;
  style?: React.CSSProperties;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({name, className = 'w-5 h-5', style}) => {
  const IconComp = ICON_MAP[name] || Layers;
  return <IconComp className={className} style={style} />;
};
