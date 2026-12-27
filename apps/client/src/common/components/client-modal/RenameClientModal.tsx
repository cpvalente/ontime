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

export function RenameClientModal({ id, name: currentName = '', isOpen, onClose }: RenameClientModalProps) {
  const [name, setName] = useState(currentName);

  const { setClientName } = setClientRemote;

  const canSubmit = name !== currentName && name !== '';

  const handleRename = (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    setClientName({ target: id, rename: name });
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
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
