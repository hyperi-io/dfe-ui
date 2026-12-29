import { Select, type SelectProps } from 'antd';
import uniq from 'lodash/uniq';

/** A tags box where Tab leaves the values alone and a pasted list is split. */
export const TagsBox = ({
  options,
  onChange,
  onInputKeyDown,
  tokenSeparators = [',', '\n'],
  ...props
}: SelectProps<string[]>) => (
  <Select<string[]>
    {...props}
    {...(!options?.length && { open: false, suffixIcon: null })}
    mode="tags"
    options={options}
    tokenSeparators={tokenSeparators}
    // A split list keeps the space after each comma.
    onChange={(values, option) =>
      onChange?.(
        uniq(values.map((value) => value.trim()).filter(Boolean)),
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
