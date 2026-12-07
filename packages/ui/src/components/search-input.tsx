import { RiCloseLine, RiSearchLine } from "@remixicon/react";
import { InputClear } from "@ui-sdk/react/input";
import { useLayoutEffect, useRef, useState } from "react";
import type { ComponentProps, Ref } from "react";

import { m } from "@zenvie/i18n/messages";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@zenvie/ui/input-group";

import { isFunction } from "#/lib/guards.ts";

function setRef<Value>(ref: Ref<Value> | undefined, value: Value) {
  if (isFunction(ref)) {
    const cleanup = ref(value);

    return () => {
      if (isFunction(cleanup)) {
        cleanup();
      } else {
        ref(null);
      }
    };
  }

  if (ref) {
    ref.current = value;
  }

  return () => {
    if (ref) {
      ref.current = null;
    }
  };
}

function SearchField({
  onBlur,
  onKeyDown,
  search,
  ...props
}: ComponentProps<typeof InputGroupInput> & {
  search: (text: string) => void;
}) {
  return (
    <InputGroupInput
      onKeyDown={(event) => {
        onKeyDown?.(event);

        if (event.key === "Enter") {
          search(event.currentTarget.value);
        }
      }}
      onBlur={(event) => {
        onBlur?.(event);
        search(event.currentTarget.value);
      }}
      {...props}
    />
  );
}

function useDebouncedSearch({
  defaultValue,
  delay,
  onSearch,
  ref,
}: {
  defaultValue: string;
  delay: number;
  onSearch: (search: string) => void;
  ref: Ref<HTMLInputElement> | undefined;
}) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const searched = useRef(defaultValue.trim());

  function search(text: string) {
    clearTimeout(timer.current);
    const trimmed = text.trim();

    if (trimmed === searched.current) {
      return;
    }

    searched.current = trimmed;
    onSearch(trimmed);
  }

  function type(text: string) {
    clearTimeout(timer.current);

    if (text.trim() === "") {
      search(text);
    } else {
      timer.current = setTimeout(() => {
        search(text);
      }, delay);
    }
  }

  function attach(node: HTMLInputElement | null) {
    const detach = setRef(ref, node);

    return () => {
      clearTimeout(timer.current);
      detach();
    };
  }

  return { attach, search, searched, timer, type };
}

const ClearSearchButton = ({ label }: { label: string }) => (
  <InputClear
    render={<InputGroupButton size="icon-xs" className="mr-1" />}
    aria-label={label}
  >
    <RiCloseLine aria-hidden="true" />
  </InputClear>
);

type SearchInputProps = Omit<
  ComponentProps<typeof InputGroupInput>,
  "type" | "defaultValue" | "value" | "controller" | "ref"
> & {
  ref?: Ref<HTMLInputElement>;
  defaultValue?: string;
  onSearch: (search: string) => void;
  delay?: number;
  size?: ComponentProps<typeof InputGroup>["size"];
  clearLabel?: string;
};

/**
 * Calls `onSearch` with the trimmed text once the typing pauses for `delay` ms, at once on Enter, on blur, or when
 * the text is cleared, and never twice in a row with the same text.
 * Uncontrolled: it shows a new `defaultValue` only when it is another search than the last it sent (Back, a reset),
 * so the search it sent coming back does not replace what was typed since.
 */
function SearchInput({
  defaultValue = "",
  onSearch,
  delay = 300,
  size = "md",
  className,
  clearLabel = m.ui_clear_search(),
  onValueChange,
  onKeyDown,
  onBlur,
  ref,
  ...props
}: SearchInputProps) {
  const { attach, search, searched, timer, type } = useDebouncedSearch({
    defaultValue,
    delay,
    onSearch,
    ref,
  });

  const [value, setValue] = useState(defaultValue);

  useLayoutEffect(() => {
    if (defaultValue.trim() === searched.current) {
      return;
    }

    clearTimeout(timer.current);
    searched.current = defaultValue.trim();
    setValue(defaultValue);
  }, [defaultValue, searched, timer]);

  return (
    <InputGroup size={size} className={className}>
      <InputGroupAddon>
        <RiSearchLine aria-hidden="true" />
      </InputGroupAddon>
      <SearchField
        search={search}
        ref={attach}
        type="search"
        value={value}
        onValueChange={(text, details) => {
          onValueChange?.(text, details);
          setValue(text);
          type(text);
        }}
        onKeyDown={onKeyDown}
        onBlur={onBlur}
        className="[&::-webkit-search-cancel-button]:appearance-none"
        {...props}
      />
      <ClearSearchButton label={clearLabel} />
    </InputGroup>
  );
}

export { SearchInput };
