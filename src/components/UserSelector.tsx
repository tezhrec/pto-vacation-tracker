import { useState } from 'react';
import { User, UserPlus, Trash2, Check, X } from 'lucide-react';
import { UserSummary } from '../types';

interface UserSelectorProps {
  users: UserSummary[];
  activeUserId: string | null;
  onSelectUser: (id: string) => void;
  onCreateUser: (name: string) => Promise<void>;
  onDeleteUser: (id: string) => Promise<void>;
  isSaving?: boolean;
}

export function UserSelector({
  users,
  activeUserId,
  onSelectUser,
  onCreateUser,
  onDeleteUser,
  isSaving = false,
}: UserSelectorProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const activeUser = users.find((u) => u.id === activeUserId);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setIsSubmitting(true);
    try {
      await onCreateUser(trimmed);
      setNewName('');
      setIsAdding(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!activeUser) return;
    if (!window.confirm(`Delete profile "${activeUser.name}" and all their saved PTO days?`)) {
      return;
    }
    setIsSubmitting(true);
    try {
      await onDeleteUser(activeUser.id);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-2">
        <User className="w-5 h-5 text-blue-600 dark:text-blue-400" />
        <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Profile:</span>
      </div>

      {users.length > 0 && !isAdding && (
        <select
          value={activeUserId ?? ''}
          onChange={(e) => onSelectUser(e.target.value)}
          disabled={isSubmitting}
          className="px-3 py-1.5 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 font-medium"
        >
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      )}

      {isAdding ? (
        <form onSubmit={handleAddSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Enter name..."
            maxLength={50}
            autoFocus
            disabled={isSubmitting}
            className="px-3 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
          />
          <button
            type="submit"
            disabled={isSubmitting || !newName.trim()}
            title="Save profile"
            className="p-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-md transition-colors"
          >
            <Check className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setIsAdding(false);
              setNewName('');
            }}
            disabled={isSubmitting}
            title="Cancel"
            className="p-1.5 bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-md transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </form>
      ) : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsAdding(true)}
            disabled={isSubmitting}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-md transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add Profile</span>
          </button>

          {activeUser && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={isSubmitting}
              title={`Delete ${activeUser.name}`}
              className="p-1.5 text-gray-500 dark:text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-md transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {isSaving && (
        <span className="text-xs text-gray-500 dark:text-gray-400">Saving...</span>
      )}
    </div>
  );
}
