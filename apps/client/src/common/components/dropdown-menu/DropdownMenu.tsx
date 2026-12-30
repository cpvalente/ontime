import { Menu as BaseMenu } from '@base-ui/react/menu';
import { PropsWithChildren } from 'react';
import { IconType } from 'react-icons';
import { IoCheckmark, IoChevronForward } from 'react-icons/io5';

import { cx } from '../../utils/styleUtils';

import style from './DropdownMenu.module.scss';

type DropdownMenuItemDivider = { type: 'divider' };
type DropdownMenuItemHeader = { type: 'header'; label: string; wrap?: boolean };
type DropdownMenuItemSubmenu = { type: 'submenu'; label: string; items: DropdownMenuOption[] };
type DropdownMenuItemCheckbox = {
  type: 'checkbox';
  label: string;
  /** state when the menu opens, it stays open and keeps its own from there */
  checked: boolean;
  onChange: (checked: boolean) => void;
};
type DropdownMenuItem = {
  type: 'item' | 'destructive';
  label: string;
  description?: string;
  icon?: IconType;
  disabled?: boolean;
  onClick: () => void;
  shortcut?: string;
};

export type DropdownMenuOption =
  | DropdownMenuItemDivider
  | DropdownMenuItemHeader
  | DropdownMenuItemSubmenu
  | DropdownMenuItemCheckbox
  | DropdownMenuItem;

interface DropdownMenuProps extends BaseMenu.Trigger.Props {
  items: DropdownMenuOption[];
  onOpenChange?: BaseMenu.Root.Props['onOpenChange'];
}

export function DropdownMenu({ items, onOpenChange, children, ...triggerProps }: PropsWithChildren<DropdownMenuProps>) {
  return (
    <BaseMenu.Root onOpenChange={onOpenChange}>
      <BaseMenu.Trigger {...triggerProps}>{children}</BaseMenu.Trigger>
      <BaseMenu.Portal>
        <BaseMenu.Positioner className={style.positioner} align='start' sideOffset={8}>
          <BaseMenu.Popup className={style.popup}>
            <MenuItems items={items} />
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  );
}

interface PositionedDropdownMenuProps {
  items: DropdownMenuOption[];
  isOpen: boolean;
  onClose: () => void;
  position: { x: number; y: number };
  /** takes the focus when the menu closes: itself, not the first field inside it */
  returnFocusTo?: HTMLElement;
}

export function PositionedDropdownMenu({
  items,
  isOpen,
  position,
  onClose,
  returnFocusTo,
}: PositionedDropdownMenuProps) {
  const focusOpener = () => {
    returnFocusTo?.focus({ preventScroll: true });
    // else the menu focuses the first field inside of it
    return false;
  };

  return (
    <BaseMenu.Root
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <BaseMenu.Trigger style={{ position: 'fixed', left: position.x, top: position.y }} aria-hidden />
      <BaseMenu.Portal>
        <BaseMenu.Positioner
          className={style.positioner}
          side='right'
          align='start'
          sideOffset={2}
          // it moves up to fit, but never under the pointer, where a second click could start an event
          collisionAvoidance={{ side: 'flip', align: 'shift' }}
        >
          <BaseMenu.Popup className={style.popup} finalFocus={returnFocusTo && focusOpener}>
            <MenuItems items={items} />
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  );
}

function MenuItems({ items }: { items: DropdownMenuOption[] }) {
  return items.map((item, index) => {
    if (item.type === 'divider') {
      return <BaseMenu.Separator key={index} className={style.separator} />;
    }
    if (item.type === 'header') {
      return (
        <BaseMenu.Group key={index}>
          <BaseMenu.GroupLabel className={cx([style.header, item.wrap && style.wrap])}>
            {item.label}
          </BaseMenu.GroupLabel>
        </BaseMenu.Group>
      );
    }
    if (item.type === 'submenu') {
      return (
        <BaseMenu.SubmenuRoot key={index}>
          <BaseMenu.SubmenuTrigger className={style.item}>
            <span className={style.label}>{item.label}</span>
            <IoChevronForward />
          </BaseMenu.SubmenuTrigger>
          <BaseMenu.Portal>
            <BaseMenu.Positioner className={style.positioner}>
              <BaseMenu.Popup className={style.popup}>
                <MenuItems items={item.items} />
              </BaseMenu.Popup>
            </BaseMenu.Positioner>
          </BaseMenu.Portal>
        </BaseMenu.SubmenuRoot>
      );
    }
    if (item.type === 'checkbox') {
      return (
        <BaseMenu.CheckboxItem
          key={index}
          className={style.item}
          defaultChecked={item.checked}
          onCheckedChange={(checked) => item.onChange(checked)}
        >
          <span className={style.label}>{item.label}</span>
          <BaseMenu.CheckboxItemIndicator className={style.check}>
            <IoCheckmark />
          </BaseMenu.CheckboxItemIndicator>
        </BaseMenu.CheckboxItem>
      );
    }
    return (
      <BaseMenu.Item
        key={index}
        className={style.item}
        onClick={item.onClick}
        disabled={item.disabled}
        data-type={item.type}
      >
        <span className={style.content}>
          <span className={style.label}>
            {item.icon && <item.icon />}
            {item.label}
          </span>
          {item.description && <span className={style.description}>{item.description}</span>}
        </span>
        {item.shortcut && <span className={style.shortcut}>{item.shortcut}</span>}
      </BaseMenu.Item>
    );
  });
}
