import { useServices } from '../Runtime'
export default function Moderation() {
  const services=useServices()
  return <>
      <div className="card">
        <div className="section-title">Review moderation</div><input id="reviewSearch" type="search" className="form-control" placeholder="Search reviews" onInput={event => { services.staffControls.filterReviews() }} /><select id="reviewState" className="form-control" aria-label="Review status" onChange={event => { services.staffControls.filterReviews() }}><option value="">All reviews</option><option>Pending</option><option>Approved</option><option>Archived</option></select>
        <div style={{overflowX: "auto"}}>
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Customer</th>
                <th>Game</th>
                <th>Rating</th>
                <th>Feedback</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody id="vouchesTableBody">
              <tr><td colSpan="7" style={{textAlign: "center", color: "var(--muted)"}}>Loading vouches...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
  </>
}
