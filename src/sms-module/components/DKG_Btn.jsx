/* eslint-disable */
import { Button, Form, message } from 'antd';
import React from 'react';
import { useSaving } from '../utils/saveActivity';

/**
 * DKG_Btn — Primary action button, styled with Sleeper Vendor design.
 * Preserves all original props: text, children, onClick, htmlType, className, disabled
 *
 * Submit buttons also give feedback:
 *  - spinner + blocked while a save request is running
 *  - the first field's error message (+N more) + scroll to that field when the form has errors
 */
const Btn = ({ text, children, onClick, htmlType, className, disabled, loading, ...rest }) => {
  const isSubmit = htmlType === 'submit';
  const form = Form.useFormInstance();
  const saving = useSaving();

  const handleClick = (e) => {
    if (onClick) onClick(e);
    if (!isSubmit || !form?.validateFields) return;
    // runs after antd's own submit validation; only reports, never submits
    setTimeout(() => {
      form.validateFields().catch((err) => {
        const fields = err?.errorFields || [];
        const first = fields[0];
        if (!first) return;
        // Show the real reason (e.g. "Heat Number must be 6 digits or smaller."), not a generic text
        const reason = (first.errors?.[0] || 'Please fill all required fields').replace(/\.$/, '');
        message.warning(fields.length > 1 ? `${reason} (+${fields.length - 1} more)` : reason);
        try { form.scrollToField(first.name, { behavior: 'smooth', block: 'center' }); } catch (_) { /* field not mounted */ }
      });
    }, 0);
  };

  return (
    <Button
      disabled={disabled}
      loading={loading || (isSubmit && saving)}
      htmlType={htmlType || 'button'}
      onClick={handleClick}
      type="primary"
      className={className}
      {...rest}
    >
      {text ? text : children}
    </Button>
  );
};

export default Btn;
