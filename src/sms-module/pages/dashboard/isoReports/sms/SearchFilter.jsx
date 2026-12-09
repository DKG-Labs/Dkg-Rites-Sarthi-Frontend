/* eslint-disable */
﻿import { Button, Form } from 'antd'
import React, { useEffect, useState } from 'react'
import CustomDatePicker from '../../../../components/DKG_CustomDatePicker'
import data from '../../../../utils/db.json'
import FormDropdownItem from '../../../../components/DKG_FormDropdownItem'
import FormInputItem from '../../../../components/DKG_FormInputItem'
import { ORGANISATION_LIST, millsForOrg } from '../../../../utils/railMillDutyRules'

/** SMS shops per manufacturer, same as SMS start duty (JSPL: SMS 2 only) */
const smsForOrg = (org, allSms) => (org === 'JSPL' ? allSms.filter((s) => s.key === 'SMS 2') : allSms)

/**
 * Shared ISO report filter. showOrganisation asks the manufacturer first (as in start duty);
 * SMS / mill options then follow it (JSPL: SMS 2, URM) and `organisation` is sent with the search.
 */
const SearchFilter = ({showDate, showShift, showRailGrade, showRailSection, showSms, onFinish, showMill, customRsL, showJn, showOrganisation}) => {
    const [form] = Form.useForm()

    const [shiftList, setShiftList] = useState(data.shiftList || []);
    const [railGradeList, setRailGradeList] = useState(data.railGradeList || []);
    const [smsList, setSmsList] = useState(data.smsList || []);
    const [millList, setMillList] = useState(data.millList || []);
    const [railSectionList, setRailSectionList] = useState(customRsL || data.railSectionList || []);
    const [formData, setFormData] = useState({
        date: null,
        shift: null,
        railGrade: null,
        railSection: null,
        jointNo: null,
        organisation: null
    })

    const org = formData.organisation
    const smsOptions = showOrganisation ? smsForOrg(org, smsList) : smsList
    const millOptions = showOrganisation ? millsForOrg(org, millList) : millList

    // Manufacturer change: JSPL fixes SMS 2 / URM, BSP clears them to be chosen again
    const handleOrganisationChange = (fieldName, value) => {
        const sms = value === 'JSPL' && showSms ? 'SMS 2' : null
        const mill = value === 'JSPL' && showMill ? 'URM' : null
        setFormData((prev) => ({ ...prev, organisation: value, sms, mill }))
        form.setFieldsValue({ sms, mill })
    }

    const handleChange = (fieldName, value) => {
        setFormData({
            ...formData,
            [fieldName]: value
        })
    }

    useEffect(() => {
        setShiftList([...(data.shiftList || [])]);
        setRailGradeList([...(data.railGradeList || [])]);
        setSmsList([...(data.smsList || [])]);
        setMillList([...(data.millList || [])]);
        if(customRsL){
            setRailSectionList([...customRsL]);
        }
        else{
            setRailSectionList([...(data.railSectionList || [])]);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [customRsL])
  return (
    <div>
      <Form form={form} layout="vertical" initialValues={formData} className='grid grid-cols-2 gap-x-2 p-4' onFinish={() => onFinish(formData)}>
        {
            showOrganisation && (
                <FormDropdownItem name="organisation" formField="organisation" label="Manufacturer" dropdownArray={ORGANISATION_LIST} onChange={handleOrganisationChange} visibleField="value"
                valueField="key" required />
            )
        }
        {
            showDate && (
                <CustomDatePicker label='Date' defaultValue={formData.date} name='date' onChange={handleChange} required/>
            )
        }
        {
            showShift && (
                <FormDropdownItem name="shift" formField="shift" label="Shift" dropdownArray={shiftList} onChange={handleChange} visibleField="key"
                valueField="key" required />
            )
        }
        {
            showRailGrade && (
                <FormDropdownItem name="railGrade" formField="railGrade" label="Rail Grade" dropdownArray={railGradeList} onChange={handleChange} visibleField="key"
                valueField="key" required />
            )
        }
        {
            showMill && (
                <FormDropdownItem name="mill" formField="mill" label="Mill" dropdownArray={millOptions} onChange={handleChange} visibleField="key"
                valueField="key" required />
            )
        }
        {
            showRailSection && (
                <FormDropdownItem name="railSection" formField="railSection" label="Rail Section" dropdownArray={railSectionList} onChange={handleChange} visibleField="key"
                valueField="key" required />
            )
        }
        {
            showSms && (
                <FormDropdownItem
                label="SMS"
                name="sms"
                formField="sms"
                dropdownArray={smsOptions}
                visibleField="value"
                valueField="key"
                onChange={handleChange}
                required
              />
            )
        }
        {
            showJn && (
                <FormInputItem name="jointNo" label="Joint Number" required onChange={handleChange} />
            )
        }
        <div className="col-span-2 grid grid-cols-2 gap-2">
            <Button htmlType="submit" className='bg-darkBlue text-white'>Search</Button>
            <Button onClick={() => window.location.reload()} className='bg-darkBlue text-white'>Reset</Button>
        </div>

      </Form>

    </div>
  )
}

export default SearchFilter
