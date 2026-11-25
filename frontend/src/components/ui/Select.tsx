import React from 'react';
import SearchableInfiniteSelect, {
  SearchableInfiniteSelectProps,
  SelectOptionItem,
  InfiniteSelectItem,
} from './SearchableInfiniteSelect';

export interface SelectOption extends SelectOptionItem {}

export interface SelectProps extends Omit<SearchableInfiniteSelectProps, 'options' | 'items'> {
  options?: SelectOption[];
  items?: InfiniteSelectItem[];
  children?: React.ReactNode;
}

export const Select: React.FC<SelectProps> = ({
  options,
  items,
  children,
  onChange,
  value,
  ...props
}) => {
  // If children were passed (e.g. <option value="X">Label</option>), parse them into options
  const parsedOptions: SelectOption[] = React.useMemo(() => {
    if (options && options.length > 0) return options;
    if (items && items.length > 0) {
      return items.map((i) => ({
        value: i.id,
        label: i.label,
        subLabel: i.subLabel,
        badge: i.badge,
        avatarText: i.avatarText,
        disabled: i.disabled,
      }));
    }

    if (children) {
      const opts: SelectOption[] = [];
      React.Children.forEach(children, (child) => {
        if (React.isValidElement(child) && child.props) {
          const val = child.props.value !== undefined ? child.props.value : child.props.children;
          const lbl = typeof child.props.children === 'string' ? child.props.children : String(val);
          opts.push({
            value: val,
            label: lbl,
            disabled: child.props.disabled,
          });
        }
      });
      return opts;
    }
    return [];
  }, [options, items, children]);

  const handleChange = (val: any) => {
    if (onChange) {
      // Support direct string or event-like object if needed
      onChange(val);
    }
  };

  return (
    <SearchableInfiniteSelect
      options={parsedOptions}
      value={value}
      onChange={handleChange}
      {...props}
    />
  );
};

export default Select;
