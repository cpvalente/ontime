import { PropsWithChildren, createContext, useCallback, useState } from 'react';

import useSettings from '../hooks-query/useSettings';
import { ontimePlaceholderSettings } from '../models/OntimeSettings';

type Permission = 'editor' | 'operator';
type Access = 'pending' | 'error' | 'granted' | 'denied';

interface AppContextType {
  editorAccess: Access;
  operatorAccess: Access;
  validate: (pin: string, permission: Permission) => boolean;
}

export const AppContext = createContext<AppContextType>({
  editorAccess: 'pending',
  operatorAccess: 'pending',
  validate: () => false,
});

const storageKeys = {
  editor: 'ontime-editor-entry',
  operator: 'ontime-operator-entry',
};

export const AppContextProvider = ({ children }: PropsWithChildren) => {
  const { status, data } = useSettings();
  const [enteredPins, setEnteredPins] = useState(() => ({
    editor: sessionStorage.getItem(storageKeys.editor),
    operator: sessionStorage.getItem(storageKeys.operator),
  }));

  // a failed refetch keeps the settings we had, so only the placeholder means that we do not know the PINs
  const hasSettings = data !== ontimePlaceholderSettings;

  const getAccess = (enteredPin: string | null, savedPin?: string | null): Access => {
    if (!hasSettings) return status === 'error' ? 'error' : 'pending';
    return isValidPin(enteredPin, savedPin) ? 'granted' : 'denied';
  };

  /**
   * Validates a pincode
   * @return boolean - whether the pin is valid
   */
  const validate = useCallback(
    (pin: string, permission: Permission): boolean => {
      if (!hasSettings) return false;

      const correct = isValidPin(pin, permission === 'editor' ? data.editorKey : data.operatorKey);
      if (correct) {
        sessionStorage.setItem(storageKeys[permission], pin);
        setEnteredPins((current) => ({ ...current, [permission]: pin }));
      }
      return correct;
    },
    [data, hasSettings],
  );

  return (
    <AppContext.Provider
      value={{
        editorAccess: getAccess(enteredPins.editor, data.editorKey),
        operatorAccess: getAccess(enteredPins.operator, data.operatorKey),
        validate,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

function isValidPin(pin: string | null, savedPin?: string | null): boolean {
  return savedPin == null || savedPin === '' || pin === savedPin;
}
