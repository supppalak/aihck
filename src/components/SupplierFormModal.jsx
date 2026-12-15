import { useState } from "react";
import { assessRisk } from "../../shared/risk.mjs";
import { Field, Modal, RiskBadge } from "./common.jsx";

const defaults = {
  name: "",
  registrationNumber: "",
  contactName: "",
  contactEmail: "",
  contactPhone: "",
  category: "Spare parts",
  location: "",
  gstNumber: "",
  annualSpend: 0,
  gstStatus: "missing",
  businessLicenseStatus: "missing",
  certificationName: "IATF 16949",
  certificationStatus: "missing",
  deliveryCapability: "meets",
  onTimeDelivery: 90,
  qualityRating: 4,
  qualityComplaints: 0,
  financialStability: "moderate",
  complianceStatus: "partial",
};

const docOptions = [
  ["missing", "Missing"],
  ["submitted", "Submitted"],
  ["verified", "Verified"],
];

export default function SupplierFormModal({ supplier, onClose, onSubmit, submitting }) {
  const [form, setForm] = useState({ ...defaults, ...(supplier || {}) });
  const [errors, setErrors] = useState({});
  const preview = assessRisk({
    ...form,
    onTimeDelivery: Number(form.onTimeDelivery),
    qualityRating: Number(form.qualityRating),
    qualityComplaints: Number(form.qualityComplaints),
  });

  const set = (key) => (event) => {
    setForm((current) => ({ ...current, [key]: event.target.value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setErrors({});
    try {
      await onSubmit({
        ...form,
        registrationNumber: String(form.registrationNumber).toUpperCase(),
        gstNumber: String(form.gstNumber).toUpperCase(),
        annualSpend: Number(form.annualSpend || 0),
        onTimeDelivery: Number(form.onTimeDelivery),
        qualityRating: Number(form.qualityRating),
        qualityComplaints: Number(form.qualityComplaints),
      });
    } catch (error) {
      setErrors(error.fields || { form: error.message });
    }
  };

  return (
    <Modal
      wide
      title={supplier ? "Update supplier record" : "Register a supplier"}
      description="The risk classification recalculates as you change the evidence below."
      onClose={onClose}
      footer={
        <>
          <div className="modal-preview">
            <span>Live risk preview</span>
            <RiskBadge level={preview.level} score={preview.score} />
          </div>
          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" form="supplier-form" className="button button-primary" disabled={submitting}>
              {submitting ? "Saving..." : supplier ? "Save changes" : "Register supplier"}
            </button>
          </div>
        </>
      }
    >
      <form id="supplier-form" onSubmit={submit} noValidate>
        {errors.form ? <p className="form-alert" role="alert">{errors.form}</p> : null}

        <section className="form-section">
          <h3>Business identity</h3>
          <div className="form-grid">
            <Field label="Supplier name" htmlFor="supplier-name" error={errors.name}>
              <input id="supplier-name" value={form.name} onChange={set("name")} required autoFocus />
            </Field>
            <Field label="Registration number" htmlFor="supplier-registration" error={errors.registrationNumber}>
              <input id="supplier-registration" value={form.registrationNumber} onChange={set("registrationNumber")} required />
            </Field>
            <Field label="Business category" htmlFor="supplier-category" error={errors.category}>
              <select id="supplier-category" value={form.category} onChange={set("category")}>
                <option>Raw materials</option>
                <option>Spare parts</option>
                <option>Electronic components</option>
                <option>Logistics</option>
              </select>
            </Field>
            <Field label="Location" htmlFor="supplier-location" error={errors.location}>
              <input id="supplier-location" value={form.location} onChange={set("location")} placeholder="City, State" required />
            </Field>
          </div>
        </section>

        <section className="form-section">
          <h3>Contact</h3>
          <div className="form-grid">
            <Field label="Contact name" htmlFor="supplier-contact" error={errors.contactName}>
              <input id="supplier-contact" value={form.contactName} onChange={set("contactName")} required />
            </Field>
            <Field label="Contact email" htmlFor="supplier-email" error={errors.contactEmail}>
              <input id="supplier-email" type="email" value={form.contactEmail} onChange={set("contactEmail")} required />
            </Field>
            <Field label="Contact phone" htmlFor="supplier-phone" error={errors.contactPhone}>
              <input id="supplier-phone" value={form.contactPhone} onChange={set("contactPhone")} required />
            </Field>
            <Field label="GST number" htmlFor="supplier-gst" error={errors.gstNumber} hint="15 letters or digits">
              <input id="supplier-gst" value={form.gstNumber} onChange={set("gstNumber")} maxLength={15} required />
            </Field>
          </div>
        </section>

        <section className="form-section">
          <h3>Document verification</h3>
          <div className="form-grid">
            <Field label="GST registration" htmlFor="gst-status" error={errors.gstStatus}>
              <select id="gst-status" value={form.gstStatus} onChange={set("gstStatus")}>
                {docOptions.map(([value, label]) => (
                  <option value={value} key={value}>{label}</option>
                ))}
              </select>
            </Field>
            <Field label="Business licence" htmlFor="license-status" error={errors.businessLicenseStatus}>
              <select id="license-status" value={form.businessLicenseStatus} onChange={set("businessLicenseStatus")}>
                {docOptions.map(([value, label]) => (
                  <option value={value} key={value}>{label}</option>
                ))}
              </select>
            </Field>
            <Field label="Required certification" htmlFor="certification-name" error={errors.certificationName}>
              <input id="certification-name" value={form.certificationName} onChange={set("certificationName")} />
            </Field>
            <Field label="Certification status" htmlFor="certification-status" error={errors.certificationStatus}>
              <select id="certification-status" value={form.certificationStatus} onChange={set("certificationStatus")}>
                {docOptions.map(([value, label]) => (
                  <option value={value} key={value}>{label}</option>
                ))}
              </select>
            </Field>
          </div>
        </section>

        <section className="form-section">
          <h3>Supplier assessment</h3>
          <div className="form-grid">
            <Field label="Delivery capability" htmlFor="delivery-capability" error={errors.deliveryCapability}>
              <select id="delivery-capability" value={form.deliveryCapability} onChange={set("deliveryCapability")}>
                <option value="meets">Meets required schedule</option>
                <option value="conditional">Meets with conditions</option>
                <option value="cannot_meet">Cannot meet schedule</option>
              </select>
            </Field>
            <Field label="On-time delivery (%)" htmlFor="on-time" error={errors.onTimeDelivery}>
              <input id="on-time" type="number" min="0" max="100" value={form.onTimeDelivery} onChange={set("onTimeDelivery")} />
            </Field>
            <Field label="Quality rating (1-5)" htmlFor="quality-rating" error={errors.qualityRating}>
              <input id="quality-rating" type="number" min="1" max="5" step="0.1" value={form.qualityRating} onChange={set("qualityRating")} />
            </Field>
            <Field label="Quality complaints" htmlFor="quality-complaints" error={errors.qualityComplaints}>
              <input id="quality-complaints" type="number" min="0" max="99" value={form.qualityComplaints} onChange={set("qualityComplaints")} />
            </Field>
            <Field label="Financial stability" htmlFor="financial-stability" error={errors.financialStability}>
              <select id="financial-stability" value={form.financialStability} onChange={set("financialStability")}>
                <option value="high">High</option>
                <option value="moderate">Moderate</option>
                <option value="low">Low</option>
              </select>
            </Field>
            <Field label="Compliance status" htmlFor="compliance-status" error={errors.complianceStatus}>
              <select id="compliance-status" value={form.complianceStatus} onChange={set("complianceStatus")}>
                <option value="compliant">Compliant</option>
                <option value="partial">Partially compliant</option>
                <option value="non_compliant">Non-compliant</option>
              </select>
            </Field>
            <Field label="Annual spend (INR)" htmlFor="annual-spend" error={errors.annualSpend} className="field-full">
              <input id="annual-spend" type="number" min="0" step="10000" value={form.annualSpend} onChange={set("annualSpend")} />
            </Field>
          </div>
        </section>
      </form>
    </Modal>
  );
}
