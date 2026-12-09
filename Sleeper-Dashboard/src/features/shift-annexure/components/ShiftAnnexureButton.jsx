import React, { useState } from 'react';
import ShiftAnnexureModal from './ShiftAnnexureModal';

/** "Annexure Daily Report" button that opens the report; the modal is mounted only while open. */
const ShiftAnnexureButton = () => {
    const [isOpen, setIsOpen] = useState(false);
    return (
        <>
            <button type="button" className="sa-open-btn" onClick={() => setIsOpen(true)}>
                Annexure Daily Report
            </button>
            {isOpen && <ShiftAnnexureModal onClose={() => setIsOpen(false)} />}
        </>
    );
};

export default ShiftAnnexureButton;
