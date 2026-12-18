/* eslint-disable */
import { Button, Input, Radio, Skeleton, Space, Table, Form, Alert, message } from 'antd'
import { BarcodeOutlined, BorderOuterOutlined, ColumnWidthOutlined, NumberOutlined, RadarChartOutlined, AimOutlined } from '@ant-design/icons'
import { SAMPLE_TABS, buildSampleDashboard } from '../../../utils/frontSharedData/aiSystem/aiSystemSampleData'
import { useRef, useState, useEffect } from 'react'
import CustomDatePicker from '../../../components/DKG_CustomDatePicker'
import Btn from '../../../components/DKG_Btn'
import {SearchOutlined} from '@ant-design/icons';
import Highlighter from 'react-highlight-words';
import FormDropdownItem from '../../../components/DKG_FormDropdownItem'
import info from '../../../utils/frontSharedData/VisualInspection/VI.json'
import { useNavigate } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { apiCall } from '../../../utils/CommonFunctions';
import {
  setSearchCriteria,
  setDashboardData,
  setPaginationData,
  setLoading,
  setError,
  clearError,
  resetDashboard
} from '../../../store/slice/aiDashboardSlice';

const { shiftList } = info;

// Last search in this session (filters + the sample it produced), so going to a rail and back keeps both
let lastSearch = null;

// Default filters on first open: today (DD/MM/YYYY) and the shift running now (A 06–14, B 14–22, C 22–06)
const todayDdMmYyyy = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};
const currentShift = () => {
  const h = new Date().getHours();
  return h >= 6 && h < 14 ? 'A' : h >= 14 && h < 22 ? 'B' : 'C';
};

const AiSystem = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  // Redux state with safety check
  const aiDashboardState = useSelector((state) => state.aiDashboard);
  const {
    searchCriteria = {},
    dashboardData = { allData: [], paginatedData: [] },
    pagination = { currentPage: 1, pageSize: 50, totalElements: 0 },
    loading = false,
    error = null,
    hasData = false
  } = aiDashboardState || {};

  // Local state for form inputs (restored from the last search, else Redux)
  const saved = lastSearch?.criteria || searchCriteria;
  // Nothing searched yet in this session: open on today's current shift and search it straight away
  const isFirstOpen = !lastSearch && !hasData;
  const [timePeriod, setTimePeriod] = useState(saved.timePeriod || 'shift')
  const [startDate, setStartDate] = useState(saved.startDate || (isFirstOpen ? todayDdMmYyyy() : ''))
  const [weekStartDate, setWeekStartDate] = useState(saved.weekStartDate || '')
  const [weekEndDate, setWeekEndDate] = useState(saved.weekEndDate || '')
  const [inspectionShift, setInspectionShift] = useState(saved.inspectionShift || (isFirstOpen ? currentShift() : ''))
  const [searchText, setSearchText] = useState('');
  const [searchedColumn, setSearchedColumn] = useState('');
  const [form] = Form.useForm();
  const { token } = useSelector((state) => state.auth);

  // Effect to restore form state from Redux when component mounts
  useEffect(() => {
    if (hasData) {
      // Restore form values from Redux state
      setTimePeriod(searchCriteria.timePeriod || 'shift');
      setStartDate(searchCriteria.startDate || '');
      setWeekStartDate(searchCriteria.weekStartDate || '');
      setWeekEndDate(searchCriteria.weekEndDate || '');
      setInspectionShift(searchCriteria.inspectionShift || '');

      // Update tabs with persisted data
      setTabs([
        {
          title: ["Total", "Rail IDs"],
          value: dashboardData.totalRailIds?.toString() || "0",
        },
        {
          title: ["Avg. Precision", "Surface Defect"],
          value: dashboardData.avgPrecisionSurfaceDefect || "0.00",
        },
        {
          title: ["Avg. Recall", "Surface Defect"],
          value: dashboardData.avgRecallSurfaceDefect || "0.00",
        },
        {
          title: ["Avg. Precision", "Dim. Variation"],
          value: dashboardData.avgPrecisionDimensionalVariation || "0.00",
        },
        {
          title: ["Avg. Recall", "Dim. Variation"],
          value: dashboardData.avgRecallDimensionalVariation || "0.00",
        },
        {
          title: ["OCR Accuracy", "Heat Number Match"],
          value: dashboardData.ocrAccuracy || "0%",
        },
      ]);
    }
  }, [hasData, searchCriteria, dashboardData]);
  const [tabs, setTabs] = useState([
    {
      title: ["Total", "Rail IDs"],
      value: "10",
    },
    {
      title: ["Avg. Precision", "Surface Defect"],
      value: "0.91",
    },
    {
      title: ["Avg. Recall", "Surface Defect"],
      value: "0.87",
    },
    {
      title: ["Avg. Precision", "Dim. Variation"],
      value: "0.54",
    },
    {
      title: ["Avg. Recall", "Dim. Variation"],
      value: "0.45",
    },
    {
      title: ["OCR Accuracy", "Heat Numbers"],
      value: "93%",
    },
  ]);

  const [abortController, setAbortController] = useState(null);

  // Last result per mode (live or sample): Shift and Date Range each keep their own, switching never mixes them
  const [results, setResults] = useState(() => lastSearch?.results || {
    shift: isFirstOpen
      ? buildSampleDashboard({ timePeriod: 'shift', startDate: todayDdMmYyyy(), inspectionShift: currentShift() })
      : null,
    dateRange: null,
  });
  const criteriaNow = (mode = timePeriod) => ({ timePeriod: mode, startDate, inspectionShift, weekStartDate, weekEndDate });
  const saveResult = (mode, value) => {
    setResults((prev) => {
      const next = { ...prev, [mode]: value };
      lastSearch = { criteria: criteriaNow(mode), results: next };
      return next;
    });
  };
  // No live rails for the searched shift / dates: keep a sample set for this mode
  const showSampleFor = () => saveResult(timePeriod, buildSampleDashboard(criteriaNow()));

  // Function to handle pagination changes using Redux
  const handlePaginationChange = (page, size) => {
    if (size && size !== pagination.pageSize) {
      // Page size changed, reset to first page
      dispatch(setPaginationData({ currentPage: 1, pageSize: size }));
    } else {
      // Just page changed
      dispatch(setPaginationData({ currentPage: page }));
    }
  };

  // Switching Shift <-> Date Range shows that mode's own last result (empty until it has been searched)
  const handleTimePeriodChange = (value) => {
    if (value === timePeriod) return;
    setTimePeriod(value);
    lastSearch = { criteria: criteriaNow(value), results };
  };

  // Search to run once the filter state has settled (first open, and after Reset)
  const [pendingSearch, setPendingSearch] = useState(isFirstOpen);

  // Reset: back to today's current shift, and search it
  const handleReset = () => {
    dispatch(resetDashboard());
    lastSearch = null;
    setResults({ shift: null, dateRange: null });
    const today = todayDdMmYyyy();
    const shift = currentShift();
    setTimePeriod('shift');
    setStartDate(today);
    setWeekStartDate('');
    setWeekEndDate('');
    setInspectionShift(shift);
    form.setFieldsValue({ timePeriod: 'shift', startDate: today, inspectionShift: shift, weekStartDate: '', weekEndDate: '' });
    setPendingSearch(true);
  };

  const handleShiftChange = (fieldName, value) => {
    if (fieldName === 'startDate') {
      setStartDate(value)
    } else {
      setInspectionShift(value)
    }
  }

  console.log(inspectionShift)

  const handleRangeChange = (fieldName, value) => {
    if (fieldName === 'weekStartDate') {
      setWeekStartDate(value);
    } else if (fieldName === 'weekEndDate') {
      setWeekEndDate(value);
    }
  }





  const searchInput = useRef(null);
  
  const handleSearch = (selectedKeys, confirm, dataIndex) => {
    confirm();
    setSearchText(selectedKeys[0]);
    setSearchedColumn(dataIndex);
  };

  const handleSearchReset = (clearFilters) => {
    clearFilters();
    setSearchText('');
  };

  const getColumnSearchProps = (dataIndex) => ({
    filterDropdown: ({ setSelectedKeys, selectedKeys, confirm, clearFilters, close }) => (
      <div
        style={{
          padding: 8,
        }}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <Input
          ref={searchInput}
          placeholder={`Search ${dataIndex}`}
          value={selectedKeys[0]}
          onChange={(e) => setSelectedKeys(e.target.value ? [e.target.value] : [])}
          onPressEnter={() => handleSearch(selectedKeys, confirm, dataIndex)}
          style={{
            marginBottom: 8,
            display: 'block',
          }}
        />
        <Space>
          <Button
            type="primary"
            onClick={() => handleSearch(selectedKeys, confirm, dataIndex)}
            icon={<SearchOutlined />}
            size="small"
            style={{
              width: 90,
            }}
          >
            Search
          </Button>
          <Button
            onClick={() => clearFilters && handleSearchReset(clearFilters)}
            size="small"
            style={{
              width: 90,
            }}
          >
            Reset
          </Button>
          <Button
            type="link"
            size="small"
            onClick={() => {
              confirm({
                closeDropdown: false,
              });
              setSearchText(selectedKeys[0]);
              setSearchedColumn(dataIndex);
            }}
          >
            Filter
          </Button>
          <Button
            type="link"
            size="small"
            onClick={() => {
              close();
            }}
          >
            close
          </Button>
        </Space>
      </div>
    ),
    filterIcon: (filtered) => (
      <SearchOutlined
        style={{
          color: filtered ? '#1677ff' : undefined,
        }}
      />
    ),
    onFilter: (value, record) =>
      record[dataIndex].toString().toLowerCase().includes(value.toLowerCase()),
    onFilterDropdownOpenChange: (visible) => {
      if (visible) {
        setTimeout(() => searchInput.current?.select(), 100);
      }
    },
    render: (text) =>
      searchedColumn === dataIndex ? (
        <Highlighter
          highlightStyle={{
            backgroundColor: '#ffc069',
            padding: 0,
          }}
          searchWords={[searchText]}
          autoEscape
          textToHighlight={text ? text.toString() : ''}
        />
      ) : (
        text
      ),
  });

  // Values as the API returns them (0–1 ratios, "N/A" when not measured); numeric sort with N/A last
  const ratio = (v) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : null;
  };
  const pct = (v) => (v === null || v === undefined || v === '' ? 'N/A' : v);
  const sortRatio = (path) => (a, b) => (ratio(path(a)) ?? -1) - (ratio(path(b)) ?? -1);

  const MatchDot = ({ match }) => (
    <span className='inline-flex items-center gap-2'>
      <span className={`h-2 w-2 rounded-full ${match ? 'bg-emerald-500' : 'bg-rose-500'}`} />
      <span className={match ? 'text-emerald-700' : 'text-rose-700'}>{match ? 'True' : 'False'}</span>
    </span>
  );

  const figure = 'tabular-nums text-slate-800';

  // KPI cards (light): icon + soft tint per metric, same order as the cards
  const KPI_STYLE = [
    { Icon: NumberOutlined, tint: 'bg-teal-50 text-teal-700' },
    { Icon: AimOutlined, tint: 'bg-indigo-50 text-indigo-600' },
    { Icon: RadarChartOutlined, tint: 'bg-sky-50 text-sky-600' },
    { Icon: ColumnWidthOutlined, tint: 'bg-amber-50 text-amber-600' },
    { Icon: BorderOuterOutlined, tint: 'bg-rose-50 text-rose-600' },
    { Icon: BarcodeOutlined, tint: 'bg-emerald-50 text-emerald-600' },
  ];

  const columns = [
    {
      title: 'Rail ID',
      dataIndex: 'railId',
      key: 'railId',
      ...getColumnSearchProps('railId'),
      sorter: (a, b) => String(a.railId).localeCompare(String(b.railId)),
      render: (railId) => (
        <a className='text-teal-700 hover:text-teal-900' onClick={() => navigate(`/sms/railDetails/${railId}`)}>{railId}</a>
      )
    },
    {
      title: 'Surface Defect Detection',
      align: 'center',
      children: [
        {
          title: 'Precision',
          dataIndex: ['surfaceDefectDetection', 'precision'],
          key: 'surfacePrecision',
          align: 'right',
          sorter: sortRatio((r) => r.surfaceDefectDetection?.precision),
          render: (v) => <span className={figure}>{pct(v)}</span>,
        },
        {
          title: 'Recall',
          dataIndex: ['surfaceDefectDetection', 'recall'],
          key: 'surfaceRecall',
          align: 'right',
          sorter: sortRatio((r) => r.surfaceDefectDetection?.recall),
          render: (v) => <span className={figure}>{pct(v)}</span>,
        },
      ],
    },
    {
      title: 'Dimensional Variation Detection',
      align: 'center',
      children: [
        {
          title: 'Precision',
          dataIndex: ['dimensionalVariationDetection', 'precision'],
          key: 'dimensionalPrecision',
          align: 'right',
          sorter: sortRatio((r) => r.dimensionalVariationDetection?.precision),
          render: (v) => <span className={figure}>{pct(v)}</span>,
        },
        {
          title: 'Recall',
          dataIndex: ['dimensionalVariationDetection', 'recall'],
          key: 'dimensionalRecall',
          align: 'right',
          sorter: sortRatio((r) => r.dimensionalVariationDetection?.recall),
          render: (v) => <span className={figure}>{pct(v)}</span>,
        },
      ],
    },
    {
      title: 'OCR Accuracy',
      dataIndex: 'ocr',
      key: 'ocr',
      sorter: (a, b) => String(a.ocr).localeCompare(String(b.ocr)),
      render: (value) => <MatchDot match={value === 'True'} />,
    },
  ];

  // What this mode shows: its own last result (live or sample), else zeros until it is searched
  const view = results[timePeriod] || {
    rails: [],
    tabs: SAMPLE_TABS.map((t) => ({ ...t, value: t.title[0] === 'OCR Accuracy' ? '0%' : t.title[0] === 'Total' ? '0' : '0.0000' })),
  };


  // Function to cancel ongoing request
  const cancelRequest = () => {
    if (abortController) {
      abortController.abort();
      setAbortController(null);
      setLoading(false);
      message.info('Request cancelled');
    }
  };

  useEffect(() => {
    if (!pendingSearch) return;
    setPendingSearch(false);
    populateData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingSearch]);

  const populateData = async () => {
    // Cancel any ongoing request
    if (abortController) {
      abortController.abort();
    }

    // Validate required fields
    if (timePeriod === 'shift' && (!startDate || !inspectionShift)) {
      message.error('Please select both start date and shift for shift-based filtering');
      return;
    }
    if (timePeriod === 'dateRange' && (!weekStartDate || !weekEndDate)) {
      message.error('Please select both From and To dates for date range filtering');
      return;
    }

    // Remember these filters (a live result keeps them; a sample result adds its sample)
    lastSearch = { criteria: criteriaNow(), results };

    let payload;
    if (timePeriod === 'shift') {
      payload = {
        startDate,
        endDate: null,
        shift: inspectionShift
      };
    } else {
      payload = {
        startDate: weekStartDate,
        endDate: weekEndDate,
        shift: null
      };
    }

    // Create new abort controller for this request
    const controller = new AbortController();
    setAbortController(controller);
    dispatch(setLoading(true));
    dispatch(clearError());

    // Set a timeout for the request (30 seconds for shift/annual, 15 seconds for weekly/monthly)
    const timeoutDuration = (timePeriod === 'shift') ? 30000 : 15000;
    const timeoutId = setTimeout(() => {
      controller.abort();
      setError(`Request timed out after ${timeoutDuration / 1000} seconds. Please try with a smaller date range or contact support.`);
      setLoading(false);
    }, timeoutDuration);

    try {
      // Use the new AI accuracy metrics API with abort signal
      const response = await apiCall("POST", "/dashboard/getAiAccuracyMetrics", token, payload, controller.signal);
      clearTimeout(timeoutId);

      if (controller.signal.aborted) {
        return; // Request was cancelled
      }

      const aiData = response.data?.responseData || {};

      // No live rails for this shift / dates: show the sample set built for this search
      if (!aiData || Object.keys(aiData).length === 0 || !(aiData.railDetails || []).length) {
        showSampleFor();
        return;
      }

      // Map the rail details to table data format
      const railDetails = aiData.railDetails || [];
      const tableData = railDetails.map((rail, index) => ({
        key: index + 1,
        railId: rail.railId,
        surfaceDefectDetection: {
          precision: rail.surfaceDefectDetection?.precision || "N/A",
          recall: rail.surfaceDefectDetection?.recall || "N/A"
        },
        dimensionalVariationDetection: {
          precision: rail.dimensionalVariationDetection?.precision || "N/A",
          recall: rail.dimensionalVariationDetection?.recall || "N/A"
        },
        ocr: rail.ocr || "False", // OCR shows True/False based on heat number comparison
      }));

      // Store search criteria and data in Redux
      dispatch(setSearchCriteria({
        timePeriod,
        startDate,
        weekStartDate,
        weekEndDate,
        inspectionShift
      }));

      // Store dashboard data in Redux (this will handle pagination automatically)
      dispatch(setDashboardData({
        allData: tableData,
        totalRailIds: aiData.totalRailIds || 0,
        avgPrecisionSurfaceDefect: aiData.avgPrecisionSurfaceDefect || "0.00",
        avgRecallSurfaceDefect: aiData.avgRecallSurfaceDefect || "0.00",
        avgPrecisionDimensionalVariation: aiData.avgPrecisionDimensionalVariation || "0.00",
        avgRecallDimensionalVariation: aiData.avgRecallDimensionalVariation || "0.00",
        ocrAccuracy: aiData.ocrAccuracy || "0%"
      }));

      // Update metrics cards with real data from API
      const liveTabs = ([
        {
          title: ["Total", "Rail IDs"],
          value: aiData.totalRailIds?.toString() || "0",
        },
        {
          title: ["Avg. Precision", "Surface Defect"],
          value: aiData.avgPrecisionSurfaceDefect || "0.00",
        },
        {
          title: ["Avg. Recall", "Surface Defect"],
          value: aiData.avgRecallSurfaceDefect || "0.00",
        },
        {
          title: ["Avg. Precision", "Dim. Variation"],
          value: aiData.avgPrecisionDimensionalVariation || "0.00",
        },
        {
          title: ["Avg. Recall", "Dim. Variation"],
          value: aiData.avgRecallDimensionalVariation || "0.00",
        },
        {
          title: ["OCR Accuracy", "Heat Number Match"],
          value: aiData.ocrAccuracy || "0%",
        },
      ]);
      setTabs(liveTabs);
      saveResult(timePeriod, { rails: tableData, tabs: liveTabs });

      // Show success message with data count
      message.success(`Successfully loaded data for ${railDetails.length} rail(s)`);

    } catch (error) {
      clearTimeout(timeoutId);
      console.error("Error fetching AI accuracy metrics:", error);

      if (error.name === 'AbortError') {
        // Request was cancelled, don't show error
        return;
      }

      // Handle different types of errors
      let errorMessage = 'An unexpected error occurred while fetching data.';

      if (error.response) {
        // Server responded with error status
        const status = error.response.status;
        if (status === 500) {
          errorMessage = 'Server error occurred. The query might be too complex or the database is overloaded. Please try with a smaller date range.';
        } else if (status === 408 || status === 504) {
          errorMessage = 'Request timed out. Please try with a smaller date range or during off-peak hours.';
        } else if (status === 400) {
          errorMessage = error.response.data?.message || 'Invalid request parameters. Please check your date range and try again.';
        } else {
          errorMessage = `Server error (${status}). Please try again later.`;
        }
      } else if (error.request) {
        // Network error
        errorMessage = 'Network error. Please check your connection and try again.';
      }

      console.warn('AI accuracy metrics unavailable:', errorMessage);
      showSampleFor();
    } finally {
      dispatch(setLoading(false));
      setAbortController(null);
    }
  };
  
  return (
    <>
      <Form initialValues={{ timePeriod, startDate, weekStartDate, weekEndDate, inspectionShift }} form={form} layout='vertical' onFinish={populateData}
        className='mb-6'>
        <h1 className='m-0 mb-5 text-2xl font-semibold text-slate-900 text-center'>AI System Accuracy Dashboard</h1>

        {/* Filter card: time period on top, fields + actions on one aligned row */}
        <div className='bg-white border border-slate-200 rounded-xl px-4 sm:px-6 pt-5'>
          <div className='flex flex-wrap items-center gap-x-6 gap-y-2 pb-4 mb-4 border-b border-slate-100'>
            <span className='text-base font-medium text-slate-800'>Time Period</span>
            <Radio.Group value={timePeriod} onChange={(e) => handleTimePeriodChange(e.target.value)} className='flex gap-6 [&_.ant-radio-wrapper]:!text-base'>
              <Radio value='shift'>Shift</Radio>
              <Radio value='dateRange'>Date Range</Radio>
            </Radio.Group>
          </div>

        <div className='grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-x-6 md:items-end'>
          {
            timePeriod === 'shift' &&
            <>
              <FormDropdownItem label="Shift" name="inspectionShift" formField="inspectionShift" dropdownArray={shiftList} visibleField="value" valueField="key" onChange={handleShiftChange} required />
              <CustomDatePicker label='Start Date' defaultValue={startDate} name='startDate' onChange={handleShiftChange} required/>
            </>
          }

          {
            timePeriod === 'dateRange' &&
            <>
              <CustomDatePicker label='From Date' name='weekStartDate' defaultValue={weekStartDate} onChange={handleRangeChange} required />
              <CustomDatePicker label='To Date' name='weekEndDate' defaultValue={weekEndDate} onChange={handleRangeChange} required />
            </>
          }



          {/* bottom padding = field bottom margin + half the height difference, so buttons sit level with the inputs */}
          <div className='flex gap-3 pb-5 md:pb-7'>
            <Btn htmlType='submit' loading={loading} disabled={loading} className='min-w-[104px]'>
              {loading ? 'Loading...' : 'Search'}
            </Btn>
            <Button onClick={handleReset} disabled={loading} className='min-w-[88px]'>
              Reset
            </Button>
            {loading && (
              <Button onClick={cancelRequest} danger>
                Cancel
              </Button>
            )}
          </div>
        </div>
        </div>
      </Form>

      {/* Error Display */}
      {error && (
        <Alert
          message="Error Loading Data"
          description={error}
          type="error"
          showIcon
          closable
          onClose={() => setError(null)}
          style={{ marginBottom: 16 }}
          action={
            <Button size="small" onClick={() => window.location.reload()}>
              Reload Page
            </Button>
          }
        />
      )}

      {/* Six KPI cards, same order as before: light cards with a tinted icon chip */}
      <section className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-6 mb-6'>
        {/* Same order and values as before: Total, Surface P, Surface R, Dim. P, Dim. R, OCR */}
        {view.tabs.map((tab, i) => {
          const { Icon, tint } = KPI_STYLE[i] || KPI_STYLE[0];
          const value = tab.value;
          return (
            <div key={i} className='bg-white border border-slate-200 rounded-xl p-5 flex items-center gap-4'>
              <span className={`h-11 w-11 shrink-0 rounded-lg flex items-center justify-center text-lg ${tint}`}>
                <Icon />
              </span>
              <div className='min-w-0'>
                <div className='text-sm text-slate-500 mb-1'>{tab.title[0]} · {tab.title[1]}</div>
                {loading ? (
                  <Skeleton.Input active size='small' style={{ width: 96 }} />
                ) : (
                  <div className='text-2xl font-semibold text-slate-900 tabular-nums leading-tight'>{value}</div>
                )}
              </div>
            </div>
          );
        })}
      </section>

      <div className='bg-white border border-slate-200 rounded-xl p-2 sm:p-4'>
        {loading ? (
          <div className='p-2'><Skeleton active title={false} paragraph={{ rows: 6 }} /></div>
        ) : (
        <Table
          columns={columns}
          scroll={{ x: 760 }}
          rowKey={(record) => record.railId}
          dataSource={view.rails}
          size='middle'
          pagination={view.rails.length <= 10 ? false : {
            defaultPageSize: 50,
            showSizeChanger: true,
            pageSizeOptions: ['10', '25', '50', '100'],
            showQuickJumper: true,
            showTotal: (total, range) =>
              `${range[0]}-${range[1]} of ${total} rails`,
          }}
          locale={{
            emptyText: 'No data available. Please search with different criteria.'
          }}
        />
        )}
      </div>
    </>
  )
}

export default AiSystem