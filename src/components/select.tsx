'use client';
import {useFrostScopeProps} from './frost';
import { useId, type ComponentProps } from 'react';
import { Select as Primitive } from 'radix-ui';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
export interface SelectProps extends ComponentProps<typeof Primitive.Root> {
  label: string;
  hideLabel?: boolean;
  placeholder?: string;
  options: {label: string; value: string; disabled?: boolean}[];
}

export function Select({label, hideLabel, placeholder = 'Choose an option', options, ...props}: SelectProps) {
  const id = useId();
  const frostScope = useFrostScopeProps();
  return (
    <div className="av-field">
      {!hideLabel && <label className="av-label" htmlFor={id}>{label}</label>}
      <Primitive.Root {...props}>
        <Primitive.Trigger id={id} aria-label={hideLabel ? label : undefined} className="av-select-trigger">
          <Primitive.Value placeholder={placeholder}/>
          <Primitive.Icon><ChevronDown size={16}/></Primitive.Icon>
        </Primitive.Trigger>
        <Primitive.Portal>
          <Primitive.Content {...frostScope} position="popper" sideOffset={6} collisionPadding={12} className="av-select-content">
            <Primitive.ScrollUpButton className="av-select-scroll"><ChevronUp size={14}/></Primitive.ScrollUpButton>
            <Primitive.Viewport>
              {options.map(option => (
                <Primitive.Item className="av-select-item" key={option.value} value={option.value} disabled={option.disabled}>
                  <Primitive.ItemText>{option.label}</Primitive.ItemText>
                  <Primitive.ItemIndicator><Check size={14}/></Primitive.ItemIndicator>
                </Primitive.Item>
              ))}
            </Primitive.Viewport>
            <Primitive.ScrollDownButton className="av-select-scroll"><ChevronDown size={14}/></Primitive.ScrollDownButton>
          </Primitive.Content>
        </Primitive.Portal>
      </Primitive.Root>
    </div>
  );
}
