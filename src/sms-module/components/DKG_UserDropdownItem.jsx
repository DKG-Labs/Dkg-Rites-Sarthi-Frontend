import React, { useEffect, useState } from 'react';
import { Form, Select, message } from 'antd';
import { useSelector } from 'react-redux';
import { fetchRailIeUsers } from '../services/railMillUserService';

/** "EMPCODE - Name" — the value stored in the duty (ie_name_1/2/3). */
const labelOf = (u) => `${u.employeeId} - ${`${u.firstName || ''} ${u.lastName || ''}`.trim()}`;

/**
 * Searchable RITES IE dropdown (rail-mill R Main IE / R Process IE users), search by employee code or name.
 * Value is the "EMPCODE - Name" string; the Form.Item owns it (name prop).
 * excludeValues: values picked in the sibling dropdowns, so one IE is not chosen twice.
 */
const DKG_UserDropdownItem = ({
  label, name, formField, onChange, required, className, disabled,
  placeholder = 'Search by employee code or name', excludeValues = [],
}) => {
  const { token } = useSelector((state) => state.auth);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!token) return;
    let alive = true;
    setLoading(true);
    fetchRailIeUsers(token)
      .then((list) => { if (alive) setUsers(list); })
      .catch(() => { if (alive) message.error({ content: 'Could not load RITES IE list', key: 'rail-ie-users' }); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [token]);

  const options = users
    .map((u) => ({ value: labelOf(u), label: labelOf(u) }))
    .filter((o) => !excludeValues.includes(o.value));

  return (
    <Form.Item
      label={label}
      name={name}
      className={className}
      rules={[{ required: !!required, message: 'Select a RITES IE' }]}
    >
      <Select
        showSearch
        allowClear
        placeholder={placeholder}
        disabled={disabled}
        loading={loading}
        options={options}
        optionFilterProp="label"
        listHeight={240}
        notFoundContent={loading ? 'Loading…' : 'No users found'}
        onChange={(v) => onChange && onChange(formField, v || '')}
        style={{ width: '100%' }}
      />
    </Form.Item>
  );
};

export default DKG_UserDropdownItem;
