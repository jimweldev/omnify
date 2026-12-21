"use client"

// EngrHQ Select: react-select styled with the design-system tokens.
// This replaces the shadcn Select. Exports Select, AsyncSelect and CreatableSelect.
//
// Every class string that carries a radius lives in a cva() below, so the registry
// generator can make it pill-shaped (control, chips) or keep it (menu, options).
import * as React from "react"
import { cva } from "class-variance-authority"
import { cn } from "cn"
import { CheckIcon, ChevronDownIcon, XIcon } from "lucide-react"
import ReactSelect, {
  components as rs,
  type ClassNamesConfig,
  type ClearIndicatorProps,
  type DropdownIndicatorProps,
  type GroupBase,
  type MultiValueRemoveProps,
  type OptionProps,
  type Props as ReactSelectProps,
  type StylesConfig,
} from "react-select"
import ReactAsyncSelect, { type AsyncProps } from "react-select/async"
import ReactCreatableSelect, { type CreatableProps } from "react-select/creatable"

const selectControlVariants = cva(
  "flex w-full items-center rounded-md border border-input bg-transparent text-sm shadow-xs transition-[color,box-shadow] dark:bg-input/30 dark:hover:bg-input/50",
  {
    variants: {
      size: {
        default: "min-h-9 pr-1 pl-2.5",
        sm: "min-h-8 pr-0.5 pl-2",
      },
    },
    defaultVariants: { size: "default" },
  }
)

const selectMultiValueVariants = cva(
  "flex items-center gap-0.5 overflow-hidden rounded-sm bg-muted text-xs font-medium text-foreground"
)

const selectMultiValueRemoveVariants = cva(
  "flex items-center rounded-sm px-0.5 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
)

const selectMenuVariants = cva(
  "z-50 mt-1 min-w-36 overflow-hidden rounded-md bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10"
)

const selectOptionVariants = cva(
  "relative flex w-full cursor-default items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-hidden select-none"
)

type SelectSize = "default" | "sm"

function selectClassNames<O, M extends boolean, G extends GroupBase<O>>(
  size: SelectSize,
  invalid: boolean
): ClassNamesConfig<O, M, G> {
  return {
    container: () => "w-full",
    control: (s) =>
      cn(
        selectControlVariants({ size }),
        s.isFocused && "border-primary ring-3 ring-primary/20 dark:ring-primary/40",
        s.isDisabled && "cursor-not-allowed opacity-50",
        invalid &&
          "border-destructive ring-3 ring-destructive/20 dark:border-destructive/50 dark:ring-destructive/40"
      ),
    valueContainer: () => (size === "sm" ? "gap-1 py-0.5" : "gap-1 py-1"),
    placeholder: () => "text-muted-foreground",
    input: () => "text-sm",
    multiValue: () => selectMultiValueVariants(),
    multiValueLabel: () => "pl-1.5",
    multiValueRemove: () => selectMultiValueRemoveVariants(),
    indicatorsContainer: () => "gap-0.5",
    indicatorSeparator: () => "hidden",
    dropdownIndicator: (s) =>
      cn("p-1 text-muted-foreground", s.isFocused && "text-foreground"),
    clearIndicator: () => "p-1 text-muted-foreground hover:text-foreground",
    menu: () => selectMenuVariants(),
    menuList: () => "p-1",
    menuPortal: () => "z-50",
    group: () => "py-0.5",
    groupHeading: () => "px-2 py-1.5 text-xs text-muted-foreground",
    option: (s) =>
      cn(
        selectOptionVariants(),
        s.isFocused && "bg-accent text-accent-foreground",
        s.isDisabled && "pointer-events-none opacity-50"
      ),
    noOptionsMessage: () => "py-6 text-center text-sm text-muted-foreground",
    loadingMessage: () => "py-6 text-center text-sm text-muted-foreground",
  }
}

function mergeClassNames<O, M extends boolean, G extends GroupBase<O>>(
  base: ClassNamesConfig<O, M, G>,
  extra?: ClassNamesConfig<O, M, G>
): ClassNamesConfig<O, M, G> {
  if (!extra) return base
  const keys = new Set([...Object.keys(base), ...Object.keys(extra)]) as Set<
    keyof ClassNamesConfig<O, M, G>
  >
  const merged: Record<string, (state: never) => string> = {}
  for (const key of keys) {
    const a = base[key] as ((state: never) => string) | undefined
    const b = extra[key] as ((state: never) => string) | undefined
    merged[key] = (state) => cn(a?.(state), b?.(state))
  }
  return merged as ClassNamesConfig<O, M, G>
}

function DropdownIndicator<O, M extends boolean, G extends GroupBase<O>>(
  props: DropdownIndicatorProps<O, M, G>
) {
  return (
    <rs.DropdownIndicator {...props}>
      <ChevronDownIcon className="size-4" />
    </rs.DropdownIndicator>
  )
}

function ClearIndicator<O, M extends boolean, G extends GroupBase<O>>(
  props: ClearIndicatorProps<O, M, G>
) {
  return (
    <rs.ClearIndicator {...props}>
      <XIcon className="size-4" />
    </rs.ClearIndicator>
  )
}

function MultiValueRemove<O, M extends boolean, G extends GroupBase<O>>(
  props: MultiValueRemoveProps<O, M, G>
) {
  return (
    <rs.MultiValueRemove {...props}>
      <XIcon className="size-3" />
    </rs.MultiValueRemove>
  )
}

function Option<O, M extends boolean, G extends GroupBase<O>>(props: OptionProps<O, M, G>) {
  return (
    <rs.Option {...props}>
      {props.children}
      {props.isSelected && (
        <span className="pointer-events-none absolute right-2 flex size-4 items-center justify-center">
          <CheckIcon className="size-4" />
        </span>
      )}
    </rs.Option>
  )
}

type EngrhqSelectProps = { size?: SelectSize }

function useSelectProps<O, M extends boolean, G extends GroupBase<O>>(
  props: ReactSelectProps<O, M, G> & EngrhqSelectProps
) {
  const { size = "default", classNames, components, instanceId, styles, ...rest } = props
  const id = React.useId()
  const invalid = rest["aria-invalid"] === true || rest["aria-invalid"] === "true"
  return {
    ...rest,
    unstyled: true,
    // react-select keeps some layout CSS even when unstyled, and its unlayered CSS beats
    // Tailwind's utilities layer. Drop the properties our classes set: the control's 38px
    // min-height (min-h-*) and the option's font-size: inherit and display: block
    // (text-sm, flex).
    styles: {
      ...styles,
      control: (base, state) => {
        const { minHeight: _drop, ...controlBase } = base
        void _drop
        return styles?.control ? styles.control(controlBase, state) : controlBase
      },
      option: (base, state) => {
        const { fontSize: _fs, display: _d, ...optionBase } = base
        void _fs
        void _d
        return styles?.option ? styles.option(optionBase, state) : optionBase
      },
    } satisfies StylesConfig<O, M, G>,
    instanceId: instanceId ?? id, // stable ids for SSR (Next.js)
    classNames: mergeClassNames(selectClassNames<O, M, G>(size, invalid), classNames),
    components: { DropdownIndicator, ClearIndicator, MultiValueRemove, Option, ...components },
  }
}

function Select<O, M extends boolean = false, G extends GroupBase<O> = GroupBase<O>>(
  props: ReactSelectProps<O, M, G> & EngrhqSelectProps
) {
  return <ReactSelect<O, M, G> {...useSelectProps(props)} />
}

function AsyncSelect<O, M extends boolean = false, G extends GroupBase<O> = GroupBase<O>>(
  props: AsyncProps<O, M, G> & EngrhqSelectProps
) {
  return <ReactAsyncSelect<O, M, G> {...(useSelectProps(props) as AsyncProps<O, M, G>)} />
}

function CreatableSelect<O, M extends boolean = false, G extends GroupBase<O> = GroupBase<O>>(
  props: CreatableProps<O, M, G> & EngrhqSelectProps
) {
  return <ReactCreatableSelect<O, M, G> {...(useSelectProps(props) as CreatableProps<O, M, G>)} />
}

export {
  AsyncSelect,
  CreatableSelect,
  Select,
  selectControlVariants,
  selectMenuVariants,
  selectOptionVariants,
}
export type { SelectSize }
