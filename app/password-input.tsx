"use client";

import { Eye, EyeOff } from "lucide-react";
import { useId, useState } from "react";

export function PasswordInput({
  label,
  name = "password",
  autoComplete,
  minLength,
  required = true,
  placeholder,
}: {
  label?: string;
  name?: string;
  autoComplete?: string;
  minLength?: number;
  required?: boolean;
  placeholder?: string;
}) {
  const [visible, setVisible] = useState(false);
  const inputId = useId();

  const field = (
    <div className="password-field">
      <input
        id={inputId}
        name={name}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        minLength={minLength}
        required={required}
        placeholder={placeholder}
      />
      <button
        type="button"
        className="password-toggle"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
        aria-pressed={visible}
      >
        {visible ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
        <span>{visible ? "Ocultar" : "Mostrar"}</span>
      </button>
    </div>
  );

  if (!label) return field;

  return (
    <div className="password-group">
      <label htmlFor={inputId}>{label}</label>
      {field}
    </div>
  );
}
