import { useMemo, useEffect, useRef, useState, useCallback } from 'react';
import { UserSettings, SelectedDay, UserSummary } from './types';
import { SettingsPanel } from './components/SettingsPanel';
import { PTOSummary } from './components/PTOSummary';
import { FloatingHolidayList } from './components/FloatingHolidayList';
import { CalendarView } from './components/CalendarView';
import { FederalHolidayList } from './components/FederalHolidayList';
import { UserSelector } from './components/UserSelector';
import { getFederalHolidaysForYear, getWeekendFederalHolidays } from './utils/federalHolidays';
import { exportToCSV, importFromCSV } from './utils/csvHelpers';
import { listUsers, createUser, getUser, saveUser, deleteUser } from './utils/api';
import { Download, Upload, AlertCircle, CheckCircle, Github, Calendar, UserPlus } from 'lucide-react';

const DEFAULT_SETTINGS: UserSettings = {
  totalPTOHours: 120,
  hoursPerDay: 8,
  darkMode: false,
  autoWeekendFloatingHolidays: true,
};

const ACTIVE_USER_KEY = 'pto-active-user';

function App() {
  const currentYear = new Date().getFullYear();
  const initialYear = currentYear >= 2026 && currentYear <= 2035 ? currentYear : 2026;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [selectedYear, setSelectedYear] = useState(initialYear);

  const [users, setUsers] = useState<UserSummary[]>([]);
  const [activeUserId, setActiveUserId] = useState<string | null>(null);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [selectedDays, setSelectedDays] = useState<SelectedDay[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [firstUserName, setFirstUserName] = useState('');

  const showNotification = useCallback((type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 3000);
  }, []);

  useEffect(() => {
    if (settings.darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [settings.darkMode]);

  const loadUserProfile = useCallback(async (id: string) => {
    const data = await getUser(id);
    setActiveUserId(data.id);
    setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
    setSelectedDays(data.selectedDays);
    try {
      window.localStorage.setItem(ACTIVE_USER_KEY, data.id);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const fetchedUsers = await listUsers();
        if (cancelled) return;
        setUsers(fetchedUsers);

        if (fetchedUsers.length > 0) {
          let savedId: string | null = null;
          try {
            savedId = window.localStorage.getItem(ACTIVE_USER_KEY);
          } catch {
            // ignore
          }
          const initialId =
            savedId && fetchedUsers.some((u) => u.id === savedId)
              ? savedId
              : fetchedUsers[0].id;
          await loadUserProfile(initialId);
        }
      } catch (error) {
        if (!cancelled) {
          showNotification(
            'error',
            error instanceof Error ? error.message : 'Failed to load profiles'
          );
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loadUserProfile, showNotification]);

  const persistUserData = useCallback(
    async (nextSettings: UserSettings, nextSelectedDays: SelectedDay[]) => {
      if (!activeUserId) return;
      setIsSaving(true);
      try {
        await saveUser(activeUserId, {
          settings: nextSettings,
          selectedDays: nextSelectedDays,
        });
      } catch (error) {
        showNotification(
          'error',
          error instanceof Error ? error.message : 'Failed to save changes'
        );
      } finally {
        setIsSaving(false);
      }
    },
    [activeUserId, showNotification]
  );

  const handleSelectUser = async (id: string) => {
    if (id === activeUserId) return;
    setIsLoading(true);
    try {
      await loadUserProfile(id);
    } catch (error) {
      showNotification(
        'error',
        error instanceof Error ? error.message : 'Failed to switch profile'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateUser = async (name: string) => {
    try {
      const created = await createUser(name);
      const nextUsers = [...users, { id: created.id, name: created.name }].sort((a, b) =>
        a.name.localeCompare(b.name)
      );
      setUsers(nextUsers);
      setActiveUserId(created.id);
      setSettings({ ...DEFAULT_SETTINGS, ...created.settings });
      setSelectedDays(created.selectedDays);
      try {
        window.localStorage.setItem(ACTIVE_USER_KEY, created.id);
      } catch {
        // ignore
      }
      showNotification('success', `Created profile "${created.name}"`);
    } catch (error) {
      showNotification(
        'error',
        error instanceof Error ? error.message : 'Failed to create profile'
      );
      throw error;
    }
  };

  const handleDeleteUser = async (id: string) => {
    try {
      await deleteUser(id);
      const remaining = users.filter((u) => u.id !== id);
      setUsers(remaining);
      if (remaining.length > 0) {
        await loadUserProfile(remaining[0].id);
      } else {
        setActiveUserId(null);
        setSettings(DEFAULT_SETTINGS);
        setSelectedDays([]);
        try {
          window.localStorage.removeItem(ACTIVE_USER_KEY);
        } catch {
          // ignore
        }
      }
      showNotification('success', 'Profile deleted');
    } catch (error) {
      showNotification(
        'error',
        error instanceof Error ? error.message : 'Failed to delete profile'
      );
    }
  };

  const handleSettingsChange = (nextSettings: UserSettings) => {
    setSettings(nextSettings);
    void persistUserData(nextSettings, selectedDays);
  };

  const federalHolidays = useMemo(() => {
    return getFederalHolidaysForYear(selectedYear);
  }, [selectedYear]);

  const federalHolidayDates = useMemo(() => {
    return new Set(federalHolidays.map((h) => h.date));
  }, [federalHolidays]);

  const isAutoFloatingEnabled = settings.autoWeekendFloatingHolidays !== false;

  const floatingHolidays = useMemo(() => {
    return getWeekendFederalHolidays(selectedYear, 8);
  }, [selectedYear]);

  const excludedFloatingSet = useMemo(() => {
    return new Set(settings.excludedFloatingHolidays ?? []);
  }, [settings.excludedFloatingHolidays]);

  const totalFloatingHours = useMemo(() => {
    return isAutoFloatingEnabled
      ? floatingHolidays
          .filter((h) => !excludedFloatingSet.has(h.date))
          .reduce((sum, h) => sum + h.hours, 0)
      : 0;
  }, [isAutoFloatingEnabled, floatingHolidays, excludedFloatingSet]);

  const handleFloatingHolidayToggle = (dateString: string) => {
    const current = settings.excludedFloatingHolidays ?? [];
    const nextExcluded = current.includes(dateString)
      ? current.filter((d) => d !== dateString)
      : [...current, dateString];
    handleSettingsChange({
      ...settings,
      excludedFloatingHolidays: nextExcluded,
    });
  };

  const handleDayToggle = (dateString: string) => {
    const existingDay = selectedDays.find((d) => d.date === dateString);
    const isFederalHoliday = federalHolidayDates.has(dateString);

    let nextDays: SelectedDay[];
    if (isFederalHoliday) {
      nextDays = existingDay
        ? selectedDays.filter((d) => d.date !== dateString)
        : [...selectedDays, { date: dateString, isFederalHoliday: true }];
    } else if (!existingDay) {
      nextDays = [...selectedDays, { date: dateString, isFederalHoliday: false, isFloatingHoliday: false }];
    } else if (!existingDay.isFloatingHoliday && totalFloatingHours > 0) {
      nextDays = selectedDays.map((d) =>
        d.date === dateString ? { ...d, isFloatingHoliday: true } : d
      );
    } else {
      nextDays = selectedDays.filter((d) => d.date !== dateString);
    }

    setSelectedDays(nextDays);
    void persistUserData(settings, nextDays);
  };

  const handleHolidayToggle = (holiday: (typeof federalHolidays)[0]) => {
    const existingDay = selectedDays.find((d) => d.date === holiday.date);
    const nextDays = existingDay
      ? selectedDays.filter((d) => d.date !== holiday.date)
      : [...selectedDays, { date: holiday.date, isFederalHoliday: true }];

    setSelectedDays(nextDays);
    void persistUserData(settings, nextDays);
  };

  const handleHalfDayToggle = (dateString: string) => {
    const nextDays = selectedDays.map((d) =>
      d.date === dateString ? { ...d, isHalfDay: !d.isHalfDay } : d
    );
    setSelectedDays(nextDays);
    void persistUserData(settings, nextDays);
  };

  const vacationDaysCount = selectedDays.filter((d) => !d.isFederalHoliday && !d.isFloatingHoliday).length;
  const usedHours = selectedDays
    .filter((d) => !d.isFederalHoliday && !d.isFloatingHoliday)
    .reduce((total, day) => {
      const hours = day.isHalfDay ? settings.hoursPerDay / 2 : settings.hoursPerDay;
      return total + hours;
    }, 0);

  const usedFloatingHours = selectedDays
    .filter((d) => d.isFloatingHoliday)
    .reduce((total, day) => {
      const hours = day.isHalfDay ? settings.hoursPerDay / 2 : settings.hoursPerDay;
      return total + hours;
    }, 0);

  const handleExport = () => {
    try {
      if (selectedDays.length === 0) {
        showNotification('error', 'No vacation days to export');
        return;
      }
      exportToCSV(selectedDays, selectedYear);
      showNotification('success', `Exported ${selectedDays.length} vacation days`);
    } catch {
      showNotification('error', 'Failed to export data');
    }
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const importedDays = await importFromCSV(file);
      setSelectedDays(importedDays);
      await persistUserData(settings, importedDays);
      showNotification('success', `Imported ${importedDays.length} vacation days`);
    } catch (error) {
      showNotification('error', error instanceof Error ? error.message : 'Failed to import data');
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFirstUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = firstUserName.trim();
    if (!trimmed) return;
    try {
      await handleCreateUser(trimmed);
      setFirstUserName('');
    } catch {
      // notification already shown
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 transition-colors">
      <div className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
            <div>
              <h1 className="text-4xl font-bold text-gray-800 dark:text-gray-100 mb-2">PTO Vacation Tracker</h1>
              <a
                href="https://github.com/tezhrec/pto-vacation-tracker"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-gray-600 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
              >
                <Github className="w-4 h-4" />
                <span>View on GitHub</span>
              </a>
            </div>
            {activeUserId && (
              <div className="flex gap-2">
                <button
                  onClick={handleImportClick}
                  className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-800 border-2 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors shadow-sm"
                >
                  <Upload className="w-4 h-4" />
                  <span className="font-medium">Import CSV</span>
                </button>
                <button
                  onClick={handleExport}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  <span className="font-medium">Export CSV</span>
                </button>
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-4 transition-colors">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <UserSelector
                users={users}
                activeUserId={activeUserId}
                onSelectUser={handleSelectUser}
                onCreateUser={handleCreateUser}
                onDeleteUser={handleDeleteUser}
                isSaving={isSaving}
              />

              <div className="flex items-center gap-3">
                <Calendar className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Planning Year:</span>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="px-3 py-1.5 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 font-medium"
                >
                  {Array.from({ length: 10 }, (_, i) => 2026 + i).map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {isLoading ? (
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-12 text-center text-gray-600 dark:text-gray-300">
            Loading profiles...
          </div>
        ) : !activeUserId ? (
          <div className="max-w-md mx-auto bg-white dark:bg-gray-800 rounded-lg shadow-md p-8 text-center">
            <UserPlus className="w-12 h-12 text-blue-600 dark:text-blue-400 mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-gray-800 dark:text-gray-100 mb-2">
              Create Your First Profile
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
              Add a profile to start tracking PTO. You can add additional profiles anytime from the top bar.
            </p>
            <form onSubmit={handleFirstUserSubmit} className="flex gap-2">
              <input
                type="text"
                value={firstUserName}
                onChange={(e) => setFirstUserName(e.target.value)}
                placeholder="e.g., Alex"
                maxLength={50}
                autoFocus
                className="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
              />
              <button
                type="submit"
                disabled={!firstUserName.trim()}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium rounded-md transition-colors"
              >
                Create
              </button>
            </form>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <CalendarView
                year={selectedYear}
                selectedDays={selectedDays}
                onDayToggle={handleDayToggle}
                onHalfDayToggle={handleHalfDayToggle}
                federalHolidayDates={federalHolidayDates}
                hoursPerDay={settings.hoursPerDay}
                hasFloatingHours={totalFloatingHours > 0}
              />
            </div>

            <div className="space-y-6">
              <SettingsPanel settings={settings} onSettingsChange={handleSettingsChange} />
              <PTOSummary
                totalHours={settings.totalPTOHours}
                usedHours={usedHours}
                vacationDays={vacationDaysCount}
                floatingHours={isAutoFloatingEnabled ? totalFloatingHours : undefined}
                usedFloatingHours={usedFloatingHours}
              />
              <FloatingHolidayList
                floatingHolidays={floatingHolidays}
                year={selectedYear}
                enabled={isAutoFloatingEnabled}
                excludedDates={settings.excludedFloatingHolidays ?? []}
                onToggleHoliday={handleFloatingHolidayToggle}
              />
              <FederalHolidayList
                holidays={federalHolidays}
                selectedDays={selectedDays}
                onHolidayToggle={handleHolidayToggle}
              />
            </div>
          </div>
        )}

        {notification && (
          <div className="fixed bottom-4 right-4 z-50 animate-slide-up">
            <div
              className={`flex items-center gap-3 px-4 py-3 rounded-lg shadow-lg ${
                notification.type === 'success'
                  ? 'bg-emerald-500 text-white'
                  : 'bg-red-500 text-white'
              }`}
            >
              {notification.type === 'success' ? (
                <CheckCircle className="w-5 h-5" />
              ) : (
                <AlertCircle className="w-5 h-5" />
              )}
              <span className="font-medium">{notification.message}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
