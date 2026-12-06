import { useState, useRef, useEffect, useMemo } from 'react'
import { ChevronDown } from 'lucide-react'

function CustomDropdown({
  value,
  onChange,
  options,
  placeholder,
  disabled = false,
  className = '',
  label,
  ariaLabel,
  maxHeight = 280,
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(-1)
  const dropdownRef = useRef(null)
  const buttonRef = useRef(null)
  const optionsRef = useRef(null)

  const filteredOptions = useMemo(() => {
    if (!placeholder) return options
    return [{ value: '', label: placeholder, disabled: true }, ...options]
  }, [options, placeholder])

  const selectedOption = useMemo(() => {
    return filteredOptions.find(opt => opt.value === value) || filteredOptions[0]
  }, [filteredOptions, value])

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false)
        setHighlightedIndex(-1)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    if (isOpen) {
      setHighlightedIndex(filteredOptions.findIndex(opt => opt.value === value))
    } else {
      setHighlightedIndex(-1)
    }
  }, [isOpen, value, filteredOptions])

  useEffect(() => {
    if (isOpen && optionsRef.current) {
      const highlighted = optionsRef.current.querySelector('[data-highlighted="true"]')
      if (highlighted) {
        highlighted.scrollIntoView({ block: 'nearest' })
      }
    }
  }, [highlightedIndex, isOpen])

  function handleKeyDown(event) {
    const enabledOptions = filteredOptions.filter(opt => !opt.disabled)

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        if (!isOpen) {
          setIsOpen(true)
        } else {
          const currentIdx = highlightedIndex
          let nextIdx = currentIdx + 1
          while (nextIdx < filteredOptions.length && filteredOptions[nextIdx].disabled) {
            nextIdx++
          }
          if (nextIdx < filteredOptions.length) {
            setHighlightedIndex(nextIdx)
          }
        }
        break

      case 'ArrowUp':
        event.preventDefault()
        if (isOpen) {
          const currentIdx = highlightedIndex
          let prevIdx = currentIdx - 1
          while (prevIdx >= 0 && filteredOptions[prevIdx].disabled) {
            prevIdx--
          }
          if (prevIdx >= 0) {
            setHighlightedIndex(prevIdx)
          }
        }
        break

      case 'Enter':
      case ' ':
        if (isOpen && highlightedIndex >= 0 && !filteredOptions[highlightedIndex].disabled) {
          event.preventDefault()
          handleSelect(filteredOptions[highlightedIndex].value)
        } else if (!isOpen) {
          event.preventDefault()
          setIsOpen(true)
        }
        break

      case 'Escape':
        setIsOpen(false)
        setHighlightedIndex(-1)
        buttonRef.current?.focus()
        break

      case 'Tab':
        setIsOpen(false)
        setHighlightedIndex(-1)
        break

      default:
        break
    }
  }

  function handleSelect(newValue) {
    if (newValue !== value) {
      onChange(newValue)
    }
    setIsOpen(false)
    setHighlightedIndex(-1)
    buttonRef.current?.focus()
  }

  function handleOptionClick(optionValue) {
    if (optionValue !== value) {
      onChange(optionValue)
    }
    setIsOpen(false)
    setHighlightedIndex(-1)
    buttonRef.current?.focus()
  }

  function handleOptionMouseEnter(index) {
    if (!filteredOptions[index].disabled) {
      setHighlightedIndex(index)
    }
  }

  return (
    <div
      ref={dropdownRef}
      className={`custom-dropdown ${className}`}
      onKeyDown={handleKeyDown}
    >
      {label && (
        <small className="dropdown-label">{label}</small>
      )}
      <button
        ref={buttonRef}
        type="button"
        className={`dropdown-trigger ${isOpen ? 'open' : ''} ${disabled ? 'disabled' : ''}`}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        aria-activedescendant={highlightedIndex >= 0 ? `option-${highlightedIndex}` : undefined}
      >
        <span className="dropdown-value">
          {selectedOption.label}
        </span>
        <ChevronDown size={14} className="dropdown-chevron" />
      </button>

      {isOpen && (
        <div
          className="dropdown-menu"
          role="listbox"
          aria-label={ariaLabel}
          style={{ maxHeight }}
        >
          <div ref={optionsRef} className="dropdown-options">
            {filteredOptions.map((option, index) => (
              <div
                key={option.value || index}
                id={`option-${index}`}
                role="option"
                aria-selected={option.value === value}
                aria-disabled={option.disabled}
                data-highlighted={index === highlightedIndex && !option.disabled}
                className={`dropdown-option ${option.disabled ? 'disabled' : ''} ${index === highlightedIndex && !option.disabled ? 'highlighted' : ''} ${option.value === value ? 'selected' : ''}`}
                onClick={() => !option.disabled && handleOptionClick(option.value)}
                onMouseEnter={() => handleOptionMouseEnter(index)}
              >
                {option.label}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default CustomDropdown