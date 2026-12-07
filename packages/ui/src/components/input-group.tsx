import { InputGroup as InputGroupPrimitive } from "@ui-sdk/react/input";
import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";

import { Button } from "@zenvie/ui/button";
import { Input, inputVariants } from "@zenvie/ui/input";
import { Textarea } from "@zenvie/ui/textarea";

const inputGroupVariants = cva("", {
  defaultVariants: { size: "md" },
  variants: {
    size: {
      lg: "h-10",
      md: "h-9",
      sm: "h-8",
    },
  },
});

function InputGroup({
  className,
  size = "md",
  ...props
}: Omit<ComponentProps<typeof InputGroupPrimitive>, "className"> & {
  className?: string | undefined;
  size?: NonNullable<VariantProps<typeof inputGroupVariants>["size"]>;
}) {
  return (
    <InputGroupPrimitive
      data-size={size}
      role="group"
      className={cn(
        inputGroupVariants({ size }),
        "group/input-group bg-input/50 has-[input:focus-visible,textarea:focus-visible]:border-ring has-[input:focus-visible,textarea:focus-visible]:ring-ring/30 has-[[data-slot][aria-invalid=true]]:border-destructive has-[[data-slot][aria-invalid=true]]:ring-destructive/20 dark:has-[[data-slot][aria-invalid=true]]:ring-destructive/40 relative flex w-full min-w-0 items-center rounded-4xl border border-transparent transition-[color,box-shadow,background-color] outline-none in-data-[slot=combobox-content]:focus-within:border-inherit in-data-[slot=combobox-content]:focus-within:ring-0 has-disabled:opacity-50 has-data-[align=block-end]:rounded-3xl has-data-[align=block-start]:rounded-3xl has-[[data-slot][aria-invalid=true]]:ring-3 has-[input:focus-visible,textarea:focus-visible]:ring-3 has-[textarea]:rounded-2xl has-[>[data-align=block-end]]:h-auto has-[>[data-align=block-end]]:flex-col has-[>[data-align=block-start]]:h-auto has-[>[data-align=block-start]]:flex-col has-[>textarea]:h-auto has-[>[data-align=block-end]]:[&>input]:pt-3 has-[>[data-align=block-start]]:[&>input]:pb-3 has-[>[data-align=inline-end]]:[&>input]:pr-1.5 has-[>[data-align=inline-start]]:[&>input]:pl-1.5",
        className
      )}
      {...props}
    />
  );
}

const inputGroupAddonVariants = cva(
  "text-muted-foreground [&>kbd]:bg-muted-foreground/10 flex h-auto cursor-text items-center justify-center gap-2 py-2 text-sm font-medium select-none group-data-[disabled=true]/input-group:opacity-50 group-data-[size=sm]/input-group:text-[0.8rem] [&>kbd]:rounded-3xl [&>kbd]:px-1.5 [&>svg:not([class*='size-'])]:size-4 group-data-[size=sm]/input-group:[&>svg:not([class*='size-'])]:size-3.5",
  {
    defaultVariants: {
      align: "inline-start",
    },
    variants: {
      align: {
        "block-end":
          "order-last w-full justify-start px-3 pb-3 group-has-[>input]/input-group:pb-3.5 [.border-t]:pt-3.5",
        "block-start":
          "order-first w-full justify-start px-3 pt-3 group-has-[>input]/input-group:pt-3.5 [.border-b]:pb-3.5",
        "inline-end": "order-last pr-3 has-[>button]:-mr-1 has-[>kbd]:-mr-1",
        "inline-start": "order-first pl-3 has-[>button]:-ml-1 has-[>kbd]:-ml-1",
      },
    },
  }
);

function InputGroupAddon({
  className,
  align = "inline-start",
  ...props
}: ComponentProps<"fieldset"> & VariantProps<typeof inputGroupAddonVariants>) {
  return (
    <fieldset
      data-slot="input-group-addon"
      data-align={align}
      className={cn(inputGroupAddonVariants({ align }), "min-w-0", className)}
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest("button")) {
          return;
        }

        event.currentTarget.parentElement?.querySelector("input")?.focus();
      }}
      {...props}
    />
  );
}

const inputGroupButtonVariants = cva(
  "flex items-center gap-2 rounded-4xl text-sm shadow-none group-data-[size=sm]/input-group:text-[0.8rem]",
  {
    defaultVariants: {
      size: "xs",
    },
    variants: {
      size: {
        "icon-sm":
          "size-8 p-0 group-data-[size=lg]/input-group:size-9 group-data-[size=sm]/input-group:size-7 has-[>svg]:p-0",
        "icon-xs":
          "size-6 rounded-xl p-0 group-data-[size=lg]/input-group:size-7 has-[>svg]:p-0",
        sm: "",
        xs: "h-6 gap-1 rounded-xl px-1.5 group-data-[size=lg]/input-group:h-7 [&>svg:not([class*='size-'])]:size-3.5",
      },
    },
  }
);

function InputGroupButton({
  className,
  type = "button",
  variant = "ghost",
  size = "xs",
  ...props
}: Omit<ComponentProps<typeof Button>, "size" | "type"> &
  VariantProps<typeof inputGroupButtonVariants> & {
    type?: "button" | "submit" | "reset";
  }) {
  return (
    <Button
      type={type}
      data-size={size}
      variant={variant}
      className={cn(inputGroupButtonVariants({ size }), className)}
      {...props}
    />
  );
}

function InputGroupText({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "text-muted-foreground flex items-center gap-2 text-sm group-data-[size=sm]/input-group:text-[0.8rem] [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  );
}

const controlClassName =
  "h-full flex-1 rounded-none md:group-data-[size=sm]/input-group:text-[0.8rem] border-0 bg-transparent shadow-none ring-0 focus-visible:ring-0 disabled:bg-transparent aria-invalid:ring-0 dark:bg-transparent dark:disabled:bg-transparent";

/** For a ui-sdk input that is not our `Input`, such as the control of a PasswordInput. */
const inputGroupInputClassName = cn(inputVariants(), controlClassName);

function InputGroupInput({
  className,
  ...props
}: Omit<ComponentProps<typeof Input>, "size">) {
  return <Input className={cn(controlClassName, className)} {...props} />;
}

function InputGroupTextarea({
  className,
  ...props
}: ComponentProps<typeof Textarea>) {
  return (
    <Textarea
      className={cn(
        "flex-1 resize-none rounded-none border-0 bg-transparent py-2.5 shadow-none ring-0 focus-visible:ring-0 disabled:bg-transparent aria-invalid:ring-0 md:group-data-[size=sm]/input-group:text-[0.8rem] dark:bg-transparent dark:disabled:bg-transparent",
        className
      )}
      {...props}
    />
  );
}

export {
  inputGroupInputClassName,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupText,
  InputGroupInput,
  InputGroupTextarea,
};
