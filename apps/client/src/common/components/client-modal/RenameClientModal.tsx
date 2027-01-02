import { type FormEvent, useState } from 'react';

import { setClientRemote } from '../../hooks/useSocket';
import Button from '../buttons/Button';
import Input from '../input/input/Input';
import Modal from '../modal/Modal';

import style from './RenameClientModal.module.scss';

const formId = 'rename-client-form';

interface RenameClientModalProps {
  id: string;
  name?: string;
  isOpen: boolean;
  onClose: () => void;
}

/** Mounts the form only while open, so it always starts from the current name */
export function RenameClientModal({ isOpen, ...formProps }: RenameClientModalProps) {
  return isOpen ? <RenameClientForm {...formProps} /> : null;
}

function RenameClientForm({ id, name: currentName = '', onClose }: Omit<RenameClientModalProps, 'isOpen'>) {
  const [name, setName] = useState(currentName);

  const { setClientName } = setClientRemote;

  const canSubmit = name !== currentName && name !== '';

  const handleRename = (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    if (setClientName({ target: id, rename: name })) onClose();
  };

  return (
    <Modal
      isOpen
      title='Rename client'
      size='small'
      showCloseButton
      showBackdrop
      onClose={onClose}
      bodyElements={
        <form id={formId} onSubmit={handleRename}>
          <label className={style.label}>
            Client name
            <Input
              height='large'
              fluid
              autoComplete='off'
              placeholder='New name'
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
        </form>
      }
      footerElements={
        <>
          <Button variant='subtle-white' onClick={onClose}>
            Cancel
          </Button>
          <Button variant='primary' type='submit' form={formId} disabled={!canSubmit}>
            Rename
          </Button>
        </>
      }
    />
  );
}
