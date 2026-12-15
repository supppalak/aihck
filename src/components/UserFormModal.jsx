import { useState } from "react";
import { Field, Modal } from "./common.jsx";

export default function UserFormModal({ onClose, onSubmit, submitting }) {
  const [form, setForm] = useState({
    name: "",
    email: "",
    title: "Procurement Manager",
    role: "manager",
    password: "",
  });
  const [errors, setErrors] = useState({});
  const set = (key) => (event) => {
    setForm((current) => ({ ...current, [key]: event.target.value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setErrors({});
    try {
      await onSubmit(form);
    } catch (error) {
      setErrors(error.fields || { form: error.message });
    }
  };

  return (
    <Modal
      title="Create a team account"
      description="Managers handle supplier assessments and approvals. Admins manage access and audit history."
      onClose={onClose}
      footer={
        <>
          <button type="button" className="button button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="user-form" className="button button-primary" disabled={submitting}>
            {submitting ? "Creating..." : "Create account"}
          </button>
        </>
      }
    >
      <form id="user-form" onSubmit={submit} noValidate>
        {errors.form ? <p className="form-alert" role="alert">{errors.form}</p> : null}
        <div className="form-grid">
          <Field label="Full name" htmlFor="user-name" error={errors.name}>
            <input id="user-name" value={form.name} onChange={set("name")} required autoFocus />
          </Field>
          <Field label="Work email" htmlFor="user-email" error={errors.email}>
            <input id="user-email" type="email" value={form.email} onChange={set("email")} required />
          </Field>
          <Field label="Role" htmlFor="user-role" error={errors.role}>
            <select id="user-role" value={form.role} onChange={set("role")}>
              <option value="manager">Procurement manager</option>
              <option value="admin">Administrator</option>
            </select>
          </Field>
          <Field label="Title" htmlFor="user-title" error={errors.title}>
            <input id="user-title" value={form.title} onChange={set("title")} required />
          </Field>
          <Field
            label="Temporary password"
            htmlFor="user-password"
            error={errors.password}
            hint="At least 8 characters with upper, lower and numeric characters."
            className="field-full"
          >
            <input id="user-password" type="password" value={form.password} onChange={set("password")} required />
          </Field>
        </div>
      </form>
    </Modal>
  );
}
