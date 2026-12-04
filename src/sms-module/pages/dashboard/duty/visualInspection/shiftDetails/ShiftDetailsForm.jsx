/* eslint-disable */
import React, { useEffect, useState } from "react";
import SubHeader from "../../../../../components/DKG_SubHeader";
import data from "../../../../../utils/frontSharedData/VisualInspection/VI.json";
import FormBody from "../../../../../components/DKG_FormBody";
import { Form, message } from "antd";
import CustomDatePicker from "../../../../../components/DKG_CustomDatePicker";
import FormInputItem from "../../../../../components/DKG_FormInputItem";
import FormDropdownItem from "../../../../../components/DKG_FormDropdownItem";
import DKG_UserDropdownItem from "../../../../../components/DKG_UserDropdownItem";
import Btn from "../../../../../components/DKG_Btn";
import FormContainer from "../../../../../components/DKG_FormContainer";
import { Navigate, useNavigate } from 'react-router-dom'
import dayjs from "dayjs"
import { useDispatch, useSelector } from "react-redux";
import { startViDuty } from "../../../../../store/slice/viDutySlice";
import { ORGANISATION_LIST, millsForOrg } from "../../../../../utils/railMillDutyRules";

const { millMaping: sampleData, millsMaping: secSampleData, shiftList, railGradeList, railSectionList } = data;

const currentDate = dayjs();
const LINE_NUMBERS = ["1", "2", "3", "4", "5", "6"].map(v => ({ key: v, value: v }));
const JSPL_STD_LENGTH = [{ key: "117", value: "117" }];
const dateFormat = "DD/MM/YYYY";

const ShiftDetailsForm = () => {
  const [form] = Form.useForm();
    const [millDropdownList, setMillDropdownList] = useState([]);
    const [stdRailLengthList, setStdRailLengthList] = useState([])
    const navigate = useNavigate();
    const [submitting, setSubmitting] = useState(false);

    const dispatch = useDispatch();
    const { dutyId } = useSelector((state) => state.viDuty);

    const [formData, setFormData] = useState({
        startDate: currentDate.format(dateFormat),
        shift: '',
        organisation: '',
        mill: '',
        lineNo: '',
        railGrade: '',
        railSection: '',
        stdOffLength: '',
        ieName1: '', // Now stores user ID instead of name
        ieName2: '', // Now stores user ID instead of name
        ieName3: '', // Now stores user ID instead of name
        rclIeName1: '',
        rclIeName2: '',
        rclIeName3: ''
    });

    const populateData = () => {
        const millDropdownList = Object.keys(sampleData).map( mill => {
          return {
            key: mill,
            value: mill
          }
        })
        setMillDropdownList([...millDropdownList])
      }
    
    useEffect(()=> {
      populateData()
    }, [])
    

    const handleFormSubmit = async () => {
        if (submitting) return;
        setSubmitting(true);
        try{
          // Map startDate to date for API compatibility
          const payload = { ...formData, date: formData.startDate };
          await dispatch(startViDuty(payload)).unwrap();
          navigate('/sms/visual/home');
        }catch(error){
          message.error(error?.message || (typeof error === "string" ? error : "Failed to start duty."));
        }finally{
          setSubmitting(false);
        }
    };

    useEffect(()=>{
        if(formData.organisation === "JSPL"){
          setStdRailLengthList(JSPL_STD_LENGTH)
        } else if(secSampleData[formData.mill]){
          const stdRailLengthList = secSampleData[formData.mill].map(mill => {
            return {
              key: mill,
              value: mill
            }
          })
          setStdRailLengthList([...stdRailLengthList])
        }
    }, [formData.mill, formData.organisation, millDropdownList])

    const handleChange = (fieldName, value) => {

      if(fieldName === "organisation"){
        // JSPL: only the URM mill and 117 m std. offered length
        const jspl = value === "JSPL";
        setFormData((prev) => ({ ...prev, organisation: value, mill: jspl ? "URM" : "", stdOffLength: jspl ? "117" : null }));
        return;
      }

      if(fieldName === "mill"){
        setFormData((prev) => {
          return {
            ...prev,
            [fieldName]: value,
            stdOffLength: prev.organisation === "JSPL" ? "117" : null
          };
        });
        return;
      }

        setFormData((prev) => {
          return {
            ...prev,
            [fieldName]: value,
          };
        });
    };

    useEffect(() => {
      form.setFieldsValue(formData)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [formData])

    if (dutyId) {
      // message.error("Duty already in progress. Cannot start new duty.");
      return <Navigate to="/sms/visual/home" />;
    }

  return (
    <FormContainer>
        <SubHeader title="Visual Inspection - Shift Details" link="/" />

        <Form layout="vertical" form={form} initialValues={formData} onFinish={handleFormSubmit}>
            <div className="grid grid-cols-2 gap-x-2">
                <CustomDatePicker label="Date" name="startDate" defaultValue={formData.startDate} onChange={handleChange} required />
                <FormDropdownItem label="Shift" name="shift" formField="shift" dropdownArray={shiftList} visibleField="value" valueField="key" onChange={handleChange} required />
            </div>

            <FormDropdownItem label="Manufacturer" name="organisation" formField="organisation" dropdownArray={ORGANISATION_LIST} valueField="key" visibleField="value" onChange={handleChange} required />

            <div className="grid grid-cols-2 gap-x-2">
                <FormDropdownItem label='Mill' name='mill' formField="mill" dropdownArray={millsForOrg(formData.organisation, millDropdownList)} disabled={!formData.organisation} valueField={'key'} visibleField={'value'} onChange={handleChange} required />
                <FormDropdownItem label ='Line Number' name='lineNo' formField="lineNo" dropdownArray={LINE_NUMBERS} valueField={'key'} visibleField={'value'} onChange = {handleChange} required />
            </div>

            <div className="grid grid-cols-2 gap-x-2">
                <FormDropdownItem label="Rail Grade" name='railGrade' formField="railGrade" dropdownArray={railGradeList} visibleField='value' valueField='key' onChange={handleChange} required/>
                <FormDropdownItem label="Rail Section" name='railSection' formField="railSection" dropdownArray={railSectionList} visibleField='value' valueField='key' onChange={handleChange} required />
            </div>

            <div className="grid grid-cols-2 gap-x-2">
                <FormDropdownItem label="Std. offered Rail Length" name='stdOffLength' formField="stdOffLength" dropdownArray={stdRailLengthList} visibleField={'value'} valueField={'key'} onChange={handleChange} required />
                <DKG_UserDropdownItem
                    label='Add Other RITES IE'
                    name='ieName1'
                    formField='ieName1'
                    onChange={handleChange}
                    excludeValues={[formData.ieName2, formData.ieName3].filter(Boolean)}
                    required
                />
            </div>

            <div className="grid grid-cols-2 gap-x-2">
                <DKG_UserDropdownItem
                    label='Add Other RITES IE (2)'
                    name='ieName2'
                    formField='ieName2'
                    onChange={handleChange}
                    excludeValues={[formData.ieName1, formData.ieName3].filter(Boolean)}
                />
                <DKG_UserDropdownItem
                    label='Add Other RITES IE (3)'
                    name='ieName3'
                    formField='ieName3'
                    onChange={handleChange}
                    excludeValues={[formData.ieName1, formData.ieName2].filter(Boolean)}
                />
            </div>
            
            <div className="grid grid-cols-2 gap-x-2">
              <FormInputItem label='Add Name of RCL IE' name='rclIeName1' onChange={handleChange} required/>
              <FormInputItem label='Add Name of RCL IE (2)' name='rclIeName2' onChange={handleChange} required/>
            </div>

            <FormInputItem label='Add Name of RCL IE (3)' name='rclIeName3' onChange={handleChange}/>
            <Btn htmlType="submit" className="flex justify-center mx-auto" loading={submitting} disabled={submitting}>
                {submitting ? "Starting Duty..." : "Start Duty"}
            </Btn>
        </Form>
    </FormContainer>
  )
}

export default ShiftDetailsForm