/* eslint-disable */
import React, { useEffect, useState } from 'react'
import {FileSearchOutlined, EyeOutlined, PieChartOutlined, FileProtectOutlined}from '@ant-design/icons';
import { message, Checkbox } from 'antd';
import FormContainer from '../../../../../components/DKG_FormContainer';
import SubHeader from '../../../../../components/DKG_SubHeader';
import GeneralInfo from '../../../../../components/DKG_GeneralInfo';

import TabList from '../../../../../components/DKG_TabList';
import FormBody from '../../../../../components/DKG_FormBody';
import FormInputItem from '../../../../../components/DKG_FormInputItem';
import Btn from '../../../../../components/DKG_Btn';
import { useNavigate } from 'react-router-dom';
import { handleChange } from '../../../../../utils/CommonFunctions';
import { useDispatch, useSelector, shallowEqual } from 'react-redux';
import { endSmsDuty, getOngoingSmsDutyDtls } from '../../../../../store/slice/smsDutySlice';

const smsDutyEndTabs = [
  {
    title: 'SMS Summary',
    icon: <FileSearchOutlined />,
    link: "/sms/sms/heatSummary"
  },
  {
    title: 'Bloom Inspection',
    icon: <EyeOutlined />,
    link: "/sms/sms/bloomInspection"
  },
  {
    title: 'Shift Reports',
    icon: <PieChartOutlined />,
    link: "/sms/sms/shiftReports"
  },
  {
    // Separate view with the 3 SMS ISO report cards
    title: 'SMS ISO Reports',
    icon: <FileProtectOutlined />,
    link: "/sms/sms/isoReports"
  },
]

const SmsDutyEnd = () => {
  // noCasting: ticked = no casting in this shift (saved as casting status NO, else YES).
  // Starts from the duty's saved status (a restarted shift keeps the earlier choice).
  // Not allowed once a heat is recorded in this shift (backend checks too).
  const savedCastingStatus = useSelector(state => state?.smsDuty?.castingStatus);
  const heatCount = useSelector(state => state?.smsDuty?.heatCount || 0);
  const hasHeats = heatCount > 0;
  const [formData, setFormData] = useState({shiftRemarks: null, noCasting: savedCastingStatus === 'NO' && !hasHeats})
  useEffect(() => {
    setFormData(prev => ({ ...prev, noCasting: savedCastingStatus === 'NO' && !hasHeats }));
  }, [savedCastingStatus, hasHeats]);
  const [submitting, setSubmitting] = useState(false);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  // Fresh heat count each time SMS Home opens (heats are added on the SMS Summary page)
  useEffect(() => { dispatch(getOngoingSmsDutyDtls()); }, [dispatch]);

  const handleFormSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await dispatch(endSmsDuty(formData)).unwrap();
      navigate('/');
    } catch (err) {
      console.error("Failed to end SMS duty:", err);
      const errMsg = err?.message || err?.error || (typeof err === "string" ? err : "Failed to end duty.");
      message.error(errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const smsGeneralInfo = useSelector(state => ({
    StartTime: state?.smsDuty?.startTime,
    Date: state?.smsDuty?.date,
    Shift: state?.smsDuty?.shift,
    Sms: state?.smsDuty?.sms,
    RailGrade: state?.smsDuty?.railGrade
  }), shallowEqual);

  return (
    <FormContainer className='flex flex-col gap-4 md:gap-8'>
    <SubHeader title='SMS - Home' link='/' />
    <GeneralInfo data={smsGeneralInfo} />

      <section>
        {/* 4 cards: 2 x 2 on small screens, one row of 4 on large screens */}
        <TabList tabList={smsDutyEndTabs} className="lg:grid-cols-4" />
      </section>

      <section>
        <FormBody
          initialValues={formData}
          onFinish={handleFormSubmit}
        >
          <div className="mb-3">
            <Checkbox
              checked={formData.noCasting}
              onChange={(e) => setFormData(prev => ({ ...prev, noCasting: e.target.checked }))}
              disabled={submitting || hasHeats}
            >
              No Casting
            </Checkbox>
            {hasHeats && (
              <div className="text-xs text-gray-500 mt-1">
                {heatCount} heat{heatCount > 1 ? 's' : ''} recorded in this shift – No Casting is not allowed.
              </div>
            )}
          </div>
          <FormInputItem placeholder='Enter Remarks' onChange={(field, value) => handleChange(field, value, setFormData)} name='shiftRemarks' required disabled={submitting}/>
            <div className="text-center">
              <Btn htmlType='submit' loading={submitting} disabled={submitting}>
                {submitting ? "Ending Duty..." : "End Duty"}
              </Btn>
            </div>
        </FormBody>
      </section>
    </FormContainer>
  )
}

export default SmsDutyEnd