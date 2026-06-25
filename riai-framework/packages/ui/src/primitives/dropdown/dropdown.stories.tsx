import React from 'react';
import type { Meta } from '@storybook/react';
import { Home01, Settings01, Trash01, Edit01, User01, Copy01, Link01 } from '@untitledui/icons';
import { Dropdown } from './dropdown';

const meta: Meta = {
  title: 'Components/Overlay/Dropdown Menu',
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
};

export default meta;

export const Basic = {
  render: () => (
    <Dropdown.Root>
      <Dropdown.DotsButton />
      <Dropdown.Popover>
        <Dropdown.Menu aria-label="Actions">
          <Dropdown.Item label="Edit" />
          <Dropdown.Item label="Duplicate" />
          <Dropdown.Item label="Share" />
          <Dropdown.Separator />
          <Dropdown.Item label="Delete" />
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown.Root>
  ),
};

export const WithIcons = {
  render: () => (
    <Dropdown.Root>
      <Dropdown.DotsButton />
      <Dropdown.Popover>
        <Dropdown.Menu aria-label="Actions">
          <Dropdown.Item label="Edit" icon={Edit01} />
          <Dropdown.Item label="Copy link" icon={Link01} />
          <Dropdown.Item label="Copy" icon={Copy01} />
          <Dropdown.Separator />
          <Dropdown.Item label="Profile" icon={User01} />
          <Dropdown.Item label="Settings" icon={Settings01} />
          <Dropdown.Separator />
          <Dropdown.Item label="Delete" icon={Trash01} />
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown.Root>
  ),
};

export const WithSections = {
  render: () => (
    <Dropdown.Root>
      <Dropdown.DotsButton />
      <Dropdown.Popover>
        <Dropdown.Menu aria-label="Actions">
          <Dropdown.Section>
            <Dropdown.SectionHeader
              style={{
                padding: '6px 16px 4px',
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: 'var(--color-text-tertiary)',
              }}
            >
              Account
            </Dropdown.SectionHeader>
            <Dropdown.Item label="Profile" icon={User01} />
            <Dropdown.Item label="Settings" icon={Settings01} />
          </Dropdown.Section>
          <Dropdown.Separator />
          <Dropdown.Section>
            <Dropdown.SectionHeader
              style={{
                padding: '6px 16px 4px',
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: 'var(--color-text-tertiary)',
              }}
            >
              Navigation
            </Dropdown.SectionHeader>
            <Dropdown.Item label="Home" icon={Home01} />
          </Dropdown.Section>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown.Root>
  ),
};

export const CheckmarkSelection = {
  render: () => (
    <Dropdown.Root>
      <Dropdown.DotsButton />
      <Dropdown.Popover>
        <Dropdown.Menu
          aria-label="Sort order"
          selectionMode="single"
          defaultSelectedKeys={['newest']}
        >
          <Dropdown.Item id="newest" label="Newest first" selectionIndicator="checkmark" />
          <Dropdown.Item id="oldest" label="Oldest first" selectionIndicator="checkmark" />
          <Dropdown.Item id="alpha" label="Alphabetical" selectionIndicator="checkmark" />
          <Dropdown.Item id="modified" label="Last modified" selectionIndicator="checkmark" />
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown.Root>
  ),
};

export const CheckboxSelection = {
  render: () => (
    <Dropdown.Root>
      <Dropdown.DotsButton />
      <Dropdown.Popover>
        <Dropdown.Menu
          aria-label="Visible columns"
          selectionMode="multiple"
          defaultSelectedKeys={['name', 'status']}
        >
          <Dropdown.Item id="name" label="Name" selectionIndicator="checkbox" />
          <Dropdown.Item id="status" label="Status" selectionIndicator="checkbox" />
          <Dropdown.Item id="owner" label="Owner" selectionIndicator="checkbox" />
          <Dropdown.Item id="created" label="Created date" selectionIndicator="checkbox" />
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown.Root>
  ),
};

export const WithAvatars = {
  render: () => (
    <Dropdown.Root>
      <Dropdown.DotsButton />
      <Dropdown.Popover>
        <Dropdown.Menu aria-label="Assign to">
          <Dropdown.Item
            label="Billy Criddle"
            avatarUrl="https://i.pravatar.cc/150?img=1"
            addon="You"
          />
          <Dropdown.Item
            label="Andris"
            avatarUrl="https://i.pravatar.cc/150?img=2"
          />
          <Dropdown.Item
            label="Thila"
            avatarUrl="https://i.pravatar.cc/150?img=4"
          />
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown.Root>
  ),
};
