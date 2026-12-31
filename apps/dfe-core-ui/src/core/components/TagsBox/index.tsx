import { Select, type SelectProps } from 'antd';
import uniq from 'lodash/uniq';

/** A tags box where Tab leaves the values alone and a pasted list is split. */
export const TagsBox = ({
  options,
  value: held,
  onChange,
  onInputKeyDown,
  tokenSeparators = [',', '\n'],
  ...props
}: SelectProps<string[]>) => (
  <Select<string[]>
    {...props}
    value={held}
    {...(!options?.length && { open: false, suffixIcon: null })}
    mode="tags"
    options={options}
    tokenSeparators={tokenSeparators}
    // A split list keeps the space after each comma. A value already held stays as it is.
    onChange={(values, option) =>
      onChange?.(
        uniq(
          values
            .map((value) => (held?.includes(value) ? value : value.trim()))
            .filter(Boolean),
        ),
        option,
      )
    }
    // The open list toggles its highlighted option on Tab.
    onInputKeyDown={(event) => {
      if (event.key === 'Tab') event.stopPropagation();
      onInputKeyDown?.(event);
    }}
  />
);
