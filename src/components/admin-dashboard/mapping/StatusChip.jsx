import React from 'react';
import { STATUS_LABEL } from './mappingConstants';

export default function StatusChip({ status }) {
  return <span className={`mm-chip mm-${status}`}>{STATUS_LABEL[status] || status}</span>;
}
