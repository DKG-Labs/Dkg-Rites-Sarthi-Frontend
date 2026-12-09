/* eslint-disable */
import React, { useState } from "react";
import FormContainer from '../../../../../components/DKG_FormContainer';
import SubHeader from '../../../../../components/DKG_SubHeader';
import FormBody from '../../../../../components/DKG_FormBody';
import data from "../../../../../utils/frontSharedData/VisualInspection/VI.json";
import { Navigate, useNavigate } from "react-router-dom";
import CustomDatePicker from '../../../../../components/DKG_CustomDatePicker';
import FormDropdownItem from '../../../../../components/DKG_FormDropdownItem';
import Btn from '../../../../../components/DKG_Btn';
import { useDispatch, useSelector } from "react-redux";
import { message } from 'antd';
import dayjs from "dayjs";
import { startSriDuty } from '../../../../../store/slice/sriDutySlice';
import { ORGANISATION_LIST, disableNonDutyDates, shiftsForDate } from "../../../../../utils/railMillDutyRules";

const { shiftList } = data;

const currentDate = dayjs();
const dateFormat = "DD/MM/YYYY";

const SRIShiftDetailsForm = () => {
  const dispatch = useDispatch();
  const { dutyId } = useSelector((state) => state.sriDuty);
    const [formData, setFormData] = useState({
        startDate: currentDate.format(dateFormat), shift: '', organisation: ''
    });
    const navigate = useNavigate();

    const handleChange = (fieldName, value) => {
        setFormData((prev) => {
          return {
            ...prev,
            [fieldName]: value,
          };
        });
    };

    const [submitting, setSubmitting] = useState(false);

    const handleFormSubmit = async () => {
      if (submitting) return;
      setSubmitting(true);
      try {
        await dispatch(startSriDuty(formData)).unwrap();
        navigate('/sms/srInspection/home');
      } catch (err) {
        message.error(err?.message || (typeof err === "string" ? err : "Failed to start duty."));
      } finally {
        setSubmitting(false);
      }
    };

    if (dutyId) {
      // message.error("Duty already in progress. Cannot start new duty.");
      return <Navigate to="/sms/srInspection/home" />;
    }

  return (
    <FormContainer>
        <SubHeader title="SRI - Start Duty" link="/" />
        <FormBody initialValues={formData} onFinish={handleFormSubmit}>
            <div className="grid grid-cols-2 gap-x-2">
              <CustomDatePicker label="Date" name="startDate" defaultValue={formData.startDate} disabledDate={disableNonDutyDates} onChange={(fieldName, value) => {
                // Yesterday allows only shift C: clear a shift that is no longer allowed
                const allowed = shiftsForDate(value, shiftList).map(s => s.key);
                setFormData(prev => ({ ...prev, [fieldName]: value, shift: allowed.includes(prev.shift) ? prev.shift : '' }));
              }} required />
              <FormDropdownItem label="Shift" name="shift" formField="shift" dropdownArray={shiftsForDate(formData.startDate, shiftList)} visibleField="value" valueField="key" onChange={handleChange} required />
            </div>

            <FormDropdownItem label="Manufacturer" name="organisation" formField="organisation" dropdownArray={ORGANISATION_LIST} visibleField="value" valueField="key" onChange={handleChange} required />

            <Btn htmlType="submit" className="flex justify-center mx-auto" loading={submitting} disabled={submitting}>
              {submitting ? "Starting Duty..." : "Start Duty"}
            </Btn>
        </FormBody>
    </FormContainer>
  )
}

export default SRIShiftDetailsForm