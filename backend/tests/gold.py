"""Hand-labelled ground truth for the sample bids (also reused by the Phase 5 evaluation)."""
from app.schemas import LLMBidExtraction, RawField

M = RawField(status="missing")


def F(value, page, excerpt, status="found", note=None):
    return RawField(value=value, page=page, excerpt=excerpt, status=status, note=note)


GOLD: dict[str, LLMBidExtraction] = {
    "bid_falcon_fleet.pdf": LLMBidExtraction(
        supplier_name=F("Falcon Fleet Services LLC", 1, "Supplier: Falcon Fleet Services LLC (fictional)"),
        bid_reference=F("FFS-B-2291", 1, "Bid reference: FFS-B-2291"),
        covered_bus_count=F("120", 1, "preventive maintenance for all 120 buses at the depot"),
        preventive_maintenance=F("included", 1, "Falcon Fleet Services will provide preventive maintenance for all 120 buses"),
        emergency_callouts=F("excluded", 1, "Emergency call-outs are excluded from this bid."),
        spare_parts=F("included", 1, "Spare parts are included for consumables and wear items listed in Annex 1."),
        emergency_response_hours=M,
        workmanship_warranty_months=F("12", 2, "We provide a 12-month workmanship warranty"),
        parts_warranty_months=F("6", 2, "a 6-month warranty on supplied spare parts"),
        exclusions=F("Emergency call-outs", 1, "Emergency call-outs are excluded from this bid."),
        bid_validity_days=F("90", 2, "This bid is valid for 90 days."),
        base_price_aed=F("1,850,000.00", 3, "Subtotal excluding VAT 1,850,000.00"),
        vat_rate_percent=F("5%", 3, "VAT at 5% 92,500.00"),
        vat_amount_aed=F("92,500.00", 3, "VAT at 5% 92,500.00"),
        total_price_aed=F("1,942,500.00", 3, "Total including VAT 1,942,500.00"),
    ),
    "bid_desert_line.pdf": LLMBidExtraction(
        supplier_name=F("Desert Line Mobility Maintenance LLC", 1, "Supplier: Desert Line Mobility Maintenance LLC (fictional)"),
        bid_reference=F("DLM-2026-077", 1, "Our reference: DLM-2026-077"),
        covered_bus_count=F("120", 1, "spare parts supply for the full fleet of 120 buses"),
        preventive_maintenance=F("included", 1, "We will deliver preventive maintenance, emergency call-outs and spare parts supply"),
        emergency_callouts=F("included", 1, "Emergency call-outs are available 24/7 from our Al Quoz workshop."),
        spare_parts=F("included", 1, "We will deliver preventive maintenance, emergency call-outs and spare parts supply"),
        emergency_response_hours=F("2", 1, "our technician will attend within 2 hours of notification"),
        workmanship_warranty_months=M,
        parts_warranty_months=M,
        exclusions=M,
        bid_validity_days=F("90", 2, "This bid is valid for 90 days from submission."),
        base_price_aed=F("2,310,000.00", 3, "Subtotal excluding VAT 2,310,000.00"),
        vat_rate_percent=F("5%", 3, "VAT at 5% 115,500.00"),
        vat_amount_aed=F("115,500.00", 3, "VAT at 5% 115,500.00"),
        total_price_aed=F("2,425,500.00", 3, "Total including VAT 2,425,500.00"),
    ),
    "bid_gulf_axle.pdf": LLMBidExtraction(
        supplier_name=F("Gulf Axle Technical Services LLC", 1, "Supplier: Gulf Axle Technical Services LLC (fictional)"),
        bid_reference=F("GATS/0412", 1, "bid number GATS/0412"),
        covered_bus_count=F("120", 1, "emergency call-outs for 120"),
        preventive_maintenance=F("included", 1, "Gulf Axle Technical Services offers preventive maintenance and emergency call-outs"),
        emergency_callouts=F("included", 1, "Gulf Axle Technical Services offers preventive maintenance and emergency call-outs"),
        spare_parts=F("included", 1, "with OEM spare parts supplied under the priced schedule"),
        emergency_response_hours=F("3 hours (22:00-06:00), 2 hours otherwise", 1,
                                   "attendance within 3 hours of a call-out between 22:00 and 06:00, and within 2 hours at other times",
                                   status="ambiguous", note="Two response times depending on time of day"),
        workmanship_warranty_months=F("12", 2, "Workmanship warranty: 12 months from completion of each service."),
        parts_warranty_months=F("12", 2, "Spare parts carry the manufacturer's warranty of 12 months."),
        exclusions=F("Damage caused by accidents or vandalism", 2, "Damage caused by accidents or vandalism is excluded."),
        bid_validity_days=F("90", 2, "Valid for 90 days."),
        base_price_aed=F("2,140,000.00", 3, "Subtotal excluding VAT 2,140,000.00"),
        vat_rate_percent=F("5%", 3, "VAT at 5% 117,000.00"),
        vat_amount_aed=F("117,000.00", 3, "VAT at 5% 117,000.00"),
        total_price_aed=F("2,257,000.00", 3, "Total including VAT 2,257,000.00"),
    ),
}
