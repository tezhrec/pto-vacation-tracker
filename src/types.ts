export interface UserSettings {
  totalPTOHours: number;
  hoursPerDay: number;
  darkMode: boolean;
  autoWeekendFloatingHolidays?: boolean;
  excludedFloatingHolidays?: string[];
}

export interface SelectedDay {
  date: string;
  isFederalHoliday: boolean;
  isHalfDay?: boolean;
  isFloatingHoliday?: boolean;
}

export interface FederalHoliday {
  name: string;
  date: string;
  month: number;
  day: number;
}

export interface FloatingHoliday {
  name: string;
  date: string;
  month: number;
  day: number;
  dayOfWeek: 'Saturday' | 'Sunday';
  hours: number;
}

export interface UserSummary {
  id: string;
  name: string;
}

export interface UserData {
  id: string;
  name: string;
  settings: UserSettings;
  selectedDays: SelectedDay[];
}
